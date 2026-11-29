const router = require('express').Router();
const { Product } = require('../models');
const { protect, adminOnly, upload } = require('../middleware');
const { gujaratiFields } = require('../services/translation');
const { storeImages, removeImages } = require('../services/product-images');
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Hidden inventory is visible only to an authenticated administrator.
router.get('/', (req, res, next) => req.query.all === '1' ? protect(req, res, () => adminOnly(req, res, next)) : next(), async (req, res) => {
  const { search, category, sort, page = 1, limit = 12, all } = req.query;
  const q = { isDeleted: { $ne: true }, ...(all === '1' ? {} : { isActive: true }) };
  if (search) q.$or = ['name', 'nameGu'].map(field => ({ [field]: new RegExp(esc(search), 'i') }));
  if (category) q.category = category;
  const sorts = { price_asc: { price: 1 }, price_desc: { price: -1 }, new: { createdAt: -1 } };
  const lim = Math.min(+limit || 12, 100);
  const [items, total, categories, categoryLabels] = await Promise.all([
    Product.find(q).sort(sorts[sort] || { createdAt: -1 }).skip((Math.max(+page, 1) - 1) * lim).limit(lim),
    Product.countDocuments(q),
    Product.distinct('category', { isActive: true, isDeleted: { $ne: true } }),
    Product.find({ isActive: true, isDeleted: { $ne: true } }).select('category categoryGu').lean(),
  ]);
  res.json({ items, total, pages: Math.ceil(total / lim), categories, categoryTranslations: Object.fromEntries(categoryLabels.filter(p => p.categoryGu).map(p => [p.category, p.categoryGu])) });
});
router.get('/:id', async (req, res) => {
  const p = await Product.findById(req.params.id).catch(() => null);
  p && p.isActive && !p.isDeleted ? res.json(p) : res.status(404).json({ message: 'Product not found' });
});
const fields = (b) => {
  const o = {};
  ['name', 'description', 'category', 'unit'].forEach((k) => b[k] !== undefined && (o[k] = b[k]));
  ['price', 'mrp', 'stock'].forEach((k) => b[k] !== undefined && b[k] !== '' && (o[k] = Number(b[k])));
  if (b.isActive !== undefined) o.isActive = b.isActive === true || b.isActive === 'true';
  return o;
};
// MRP is the printed maximum price, so it can never be below the selling price (an empty MRP is fine).
const mrpError = p => Number(p.mrp) > 0 && Number(p.mrp) < Number(p.price) ? `MRP (â‚¹${p.mrp}) cannot be lower than the selling price (â‚¹${p.price}). Check both prices.` : null;
router.post('/', protect, adminOnly, upload.array('images'), async (req, res) => {
  let images;
  try {
    const draft = new Product(fields(req.body));
    const validation = draft.validateSync();
    if (validation) return res.status(400).json({ message: validation.message });
    if (mrpError(draft)) return res.status(400).json({ message: mrpError(draft) });
    const data = draft.toObject();
    const gujarati = await gujaratiFields({ ...data, ...Object.fromEntries(['nameGu', 'descriptionGu', 'categoryGu', 'unitGu'].filter(k => req.body[k] !== undefined).map(k => [k, req.body[k]])) });
    images = await storeImages(req.files);
    const p = await Product.create({ ...data, ...gujarati, images });
    res.status(201).json(p);
  } catch (error) { if (images && process.env.UPLOAD_STORAGE === 'mongodb') await removeImages(images).catch(() => {}); res.status(error.status || 400).json({ message: error.message }); }
});
router.post('/translate', protect, adminOnly, require('express-rate-limit')({ windowMs: 60000, limit: 15 }), async (req, res) => {
  try { res.json(await gujaratiFields(req.body, {}, { strict: true })); }
  catch (error) { res.status(error.status || 503).json({ message: error.message }); }
});
router.put('/:id', protect, adminOnly, upload.array('images'), async (req, res) => {
  let images;
  try {
  const p = await Product.findById(req.params.id);
  if (!p || p.isDeleted) return res.status(404).json({ message: 'Product not found' });
  const changes = fields(req.body);
  // The admin form no longer has an MRP field, so drop an old MRP that a new, higher price has overtaken.
  if (changes.mrp === undefined && changes.price !== undefined && p.mrp > 0 && p.mrp < changes.price) p.mrp = undefined;
  const priceCheck = mrpError({ price: changes.price ?? p.price, mrp: changes.mrp ?? p.mrp });
  if (priceCheck) return res.status(400).json({ message: priceCheck });
  const gujarati = await gujaratiFields(req.body, p);
  Object.assign(p, changes);
  Object.assign(p, gujarati);
  // keepImages (JSON list of the product's current photo URLs, in display order) lets the admin remove single
  // photos; new uploads are added after them. Without it, new uploads replace all photos (older app versions).
  let dropped = [];
  if (req.body.keepImages !== undefined) {
    let keep;
    try { keep = JSON.parse(req.body.keepImages); } catch { keep = null; }
    if (!Array.isArray(keep) || keep.some(url => typeof url !== 'string')) return res.status(400).json({ message: 'Photo list is not valid. Refresh and try again.' });
    const current = p.images || [];
    const kept = [...new Set(keep)].filter(url => current.includes(url));
    if (req.files?.length) images = await storeImages(req.files);
    dropped = current.filter(url => !kept.includes(url));
    p.images = [...kept, ...(images || [])];
  } else if (req.files?.length) { images = await storeImages(req.files); p.images = images; }
  await p.save();
  if (dropped.length && process.env.UPLOAD_STORAGE === 'mongodb') await removeImages(dropped).catch(() => {});
  if (p.stock > 0 && p.isActive) await require('../services/notifications').safely(() => require('../services/notifications').notifyRestockedProduct(p._id));
  res.json(p);
  } catch (error) { if (images && process.env.UPLOAD_STORAGE === 'mongodb') await removeImages(images).catch(() => {}); res.status(error.status || 400).json({ message: error.message }); }
});
// Quick stock change from the admin catalogue. $inc keeps it correct even while orders deduct stock at the same time.
router.patch('/:id/stock', protect, adminOnly, async (req, res) => {
  try {
    const delta = Number(req.body?.delta);
    if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 10000) return res.status(400).json({ message: 'Enter a whole-number stock change.' });
    if (!require('mongoose').isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid product ID' });
    const product = await Product.findOneAndUpdate({ _id: req.params.id, isDeleted: { $ne: true }, ...(delta < 0 ? { stock: { $gte: -delta } } : {}) }, { $inc: { stock: delta } }, { new: true });
    if (!product) {
      const exists = await Product.findOne({ _id: req.params.id, isDeleted: { $ne: true } });
      return res.status(exists ? 409 : 404).json({ message: exists ? 'Stock cannot go below zero.' : 'Product not found' });
    }
    if (delta > 0 && product.isActive) await require('../services/notifications').safely(() => require('../services/notifications').notifyRestockedProduct(product._id));
    res.json(product);
  } catch { res.status(500).json({ message: 'Could not update stock. Please try again.' }); }
});
// Archive removed products so existing orders retain their product references.
router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    if (!require('mongoose').isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid product ID' });
    const product = await Product.findByIdAndUpdate(req.params.id, { isActive: false, isDeleted: true }, { new: true });
    if (!product) return res.status(404).json({ message: 'Product not found' });
    res.json({ ok: true });
  } catch { res.status(500).json({ message: 'Could not remove the product. Please try again.' }); }
});
module.exports = router;

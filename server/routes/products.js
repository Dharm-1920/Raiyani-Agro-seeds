const router = require('express').Router();
const jwt = require('jsonwebtoken');
const { Product, User, Order, Enquiry, CounterBill } = require('../models');
const { protect, adminOnly, upload } = require('../middleware');
const { gujaratiFields } = require('../services/translation');
const { storeImages, removeImages } = require('../services/product-images');
const { CROP_KEYS, cropRegex, cropsInText, esc } = require('../services/catalog-meta');
const text = value => typeof value === 'string' ? value.trim() : '';

// Prices stay private unless the shop ticks "Show price online". Administrators (counter billing) always see them.
async function isAdmin(req) {
  const token = req.cookies?.token || (req.headers.authorization || '').replace('Bearer ', '');
  if (!token) return false;
  try {
    const { id, version = 0 } = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    const user = await User.findById(id).select('role authVersion').lean();
    return Boolean(user && user.role === 'admin' && version === (user.authVersion || 0));
  } catch { return false; }
}
const publicView = (product, admin) => {
  const p = typeof product.toObject === 'function' ? product.toObject() : { ...product };
  if (!admin && !(p.priceVisible && p.price > 0)) { delete p.price; delete p.mrp; }
  delete p.cancellationRestocks;
  return p;
};
// Browsers may reuse a product list for a short while (instant back/forward, fewer requests on slow 3G).
// "private" keeps shared caches from mixing an administrator's view (with prices) with the public one.
const cacheFor = (res, admin) => res.set({ 'Cache-Control': admin ? 'private, no-store' : 'private, max-age=30, stale-while-revalidate=300', Vary: 'Cookie' });

// Filter options for the shop (brands, pack sizes, crops, categories). Rebuilt at most once a minute or after a change.
let facetCache = null;
const clearFacets = () => { facetCache = null; };
// Older products keep their pack in "unit" (e.g. "5 kg"); plain units like "kg" or "bag" are not pack sizes.
const packOf = p => p.packSize || (/\d/.test(p.unit || '') ? p.unit : '');
async function facets() {
  if (facetCache && Date.now() - facetCache.at < 60000) return facetCache.data;
  const products = await Product.find({ isActive: true, isDeleted: { $ne: true } }).select('name nameGu category categoryGu brand packSize unit crops').lean();
  const unique = values => [...new Set(values.map(v => String(v || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' }));
  const crops = CROP_KEYS.filter(key => products.some(p => p.crops?.includes(key) || cropRegex(key).test(`${p.name} ${p.nameGu || ''}`)));
  const data = {
    categories: unique(products.map(p => p.category)),
    categoryTranslations: Object.fromEntries(products.filter(p => p.categoryGu).map(p => [p.category, p.categoryGu])),
    facets: { brands: unique(products.map(p => p.brand)), packSizes: unique(products.map(packOf)), crops },
  };
  facetCache = { at: Date.now(), data };
  return data;
}

// "Popular" = most sold or asked for (website orders, counter bills and enquiries). Recounted every 10 minutes.
let popularCache = null;
async function popularity() {
  if (popularCache && Date.now() - popularCache.at < 600000) return popularCache.map;
  const count = [{ $unwind: '$items' }, { $group: { _id: '$items.product', n: { $sum: '$items.qty' } } }];
  const lists = await Promise.all([
    Order.aggregate([{ $match: { orderStatus: { $ne: 'cancelled' } } }, ...count]),
    CounterBill.aggregate(count),
    Enquiry.aggregate(count),
  ]).catch(() => [[], [], []]);
  const map = new Map();
  lists.flat().forEach(row => { if (row._id) map.set(String(row._id), (map.get(String(row._id)) || 0) + (row.n || 0)); });
  popularCache = { at: Date.now(), map };
  return map;
}

/** Builds the product query from the shop filters. Search matches English and Gujarati names, brand, category and crop words. */
function productQuery(query, includeHidden) {
  const and = [{ isDeleted: { $ne: true } }];
  if (!includeHidden) and.push({ isActive: true });
  const search = text(query.search).slice(0, 80);
  for (const token of search.split(/\s+/).filter(Boolean).slice(0, 6)) {
    const pattern = new RegExp(esc(token), 'i');
    const or = ['name', 'nameGu', 'category', 'categoryGu', 'brand', 'packSize', 'unit', 'unitGu'].map(field => ({ [field]: pattern }));
    const crops = cropsInText(token);
    if (crops.length) { or.push({ crops: { $in: crops } }); crops.forEach(key => { or.push({ name: cropRegex(key) }, { nameGu: cropRegex(key) }); }); }
    and.push({ $or: or });
  }
  const category = text(query.category);
  if (category) and.push({ category });
  const crop = text(query.crop);
  if (CROP_KEYS.includes(crop)) and.push({ $or: [{ crops: crop }, { name: cropRegex(crop) }, { nameGu: cropRegex(crop) }] });
  const brand = text(query.brand);
  if (brand) and.push({ brand: new RegExp(`^${esc(brand)}$`, 'i') });
  const pack = text(query.pack);
  if (pack) {
    const exact = new RegExp(`^${esc(pack)}$`, 'i');
    and.push({ $or: [{ packSize: exact }, { packSize: { $in: ['', null] }, unit: exact }] });
  }
  if (query.inStock === '1') and.push({ stock: { $gt: 0 } });
  // The cart refreshes the current price and stock of its own products in one request.
  const ids = text(query.ids).split(',').filter(id => require('mongoose').isValidObjectId(id)).slice(0, 100);
  if (text(query.ids)) and.push({ _id: { $in: ids } });
  return { $and: and };
}

// Hidden inventory is visible only to an authenticated administrator.
router.get('/', (req, res, next) => req.query.all === '1' ? protect(req, res, () => adminOnly(req, res, next)) : next(), async (req, res) => {
  try {
    const all = req.query.all === '1';
    const admin = all || await isAdmin(req);
    const lim = Math.min(Math.max(+req.query.limit || 12, 1), 100), page = Math.max(+req.query.page || 1, 1);
    const q = productQuery(req.query, all);
    const sort = text(req.query.sort);
    let items, total;
    if (sort === 'popular') {
      // The catalogue is small, so rank in memory and then take the page.
      const [matching, popular] = await Promise.all([Product.find(q).sort({ createdAt: -1 }).limit(1000).lean(), popularity()]);
      matching.sort((a, b) => (popular.get(String(b._id)) || 0) - (popular.get(String(a._id)) || 0));
      total = matching.length; items = matching.slice((page - 1) * lim, page * lim);
    } else {
      const order = sort === 'name' ? { name: 1 } : { createdAt: -1 };
      [items, total] = await Promise.all([
        Product.find(q).sort(order).collation({ locale: 'en', strength: 2 }).skip((page - 1) * lim).limit(lim).lean(),
        Product.countDocuments(q),
      ]);
    }
    const meta = await facets();
    cacheFor(res, admin);
    res.json({ items: items.map(p => publicView(p, admin)), total, pages: Math.ceil(total / lim), ...meta });
  } catch (error) { console.error(error); res.status(503).json({ message: 'Products could not be loaded. Please try again shortly.' }); }
});
router.get('/:id', async (req, res) => {
  try {
    const p = await Product.findById(req.params.id).lean().catch(() => null);
    if (!p || !p.isActive || p.isDeleted) return res.status(404).json({ message: 'Product not found' });
    const admin = await isAdmin(req);
    cacheFor(res, admin);
    res.json(publicView(p, admin));
  } catch { res.status(503).json({ message: 'Product could not be loaded. Please try again shortly.' }); }
});

const parseCrops = value => {
  let list = value;
  if (typeof value === 'string') { try { list = JSON.parse(value); } catch { list = value.split(','); } }
  return [...new Set((Array.isArray(list) ? list : []).map(v => String(v).trim()))].filter(key => CROP_KEYS.includes(key));
};
const fields = (b) => {
  const o = {};
  ['name', 'description', 'category', 'unit'].forEach((k) => b[k] !== undefined && (o[k] = b[k]));
  ['packSize', 'brand'].forEach(k => { if (b[k] !== undefined) o[k] = String(b[k]).trim(); });
  ['price', 'stock'].forEach((k) => b[k] !== undefined && b[k] !== '' && (o[k] = Number(b[k])));
  // An empty MRP clears it.
  if (b.mrp !== undefined) o.mrp = b.mrp === '' || b.mrp === null ? null : Number(b.mrp);
  if (b.crops !== undefined) o.crops = parseCrops(b.crops);
  if (b.isActive !== undefined) o.isActive = b.isActive === true || b.isActive === 'true';
  if (b.priceVisible !== undefined) o.priceVisible = b.priceVisible === true || b.priceVisible === 'true';
  return o;
};
// Numbers only; MRP is the printed maximum price, so it can never be below the selling price (an empty MRP is fine).
const priceError = p => {
  for (const [key, label] of [['price', 'Price'], ['mrp', 'MRP']]) {
    if (p[key] !== undefined && p[key] !== null && (!Number.isFinite(Number(p[key])) || Number(p[key]) < 0)) return `${label} must be a number of 0 or more.`;
  }
  if (Number(p.mrp) > 0 && Number(p.mrp) < Number(p.price)) return `MRP (₹${p.mrp}) cannot be lower than the selling price (₹${p.price}). Check both prices.`;
  if (p.priceVisible && !(Number(p.price) > 0)) return 'Enter a price before showing it online.';
  return null;
};
router.post('/', protect, adminOnly, upload.array('images'), async (req, res) => {
  let images;
  try {
    const changes = fields(req.body);
    const check = priceError(changes);
    if (check) return res.status(400).json({ message: check });
    const draft = new Product(changes);
    const validation = draft.validateSync();
    if (validation) return res.status(400).json({ message: validation.message });
    const data = draft.toObject();
    const gujarati = await gujaratiFields({ ...data, ...Object.fromEntries(['nameGu', 'descriptionGu', 'categoryGu', 'unitGu'].filter(k => req.body[k] !== undefined).map(k => [k, req.body[k]])) });
    images = await storeImages(req.files);
    const p = await Product.create({ ...data, ...gujarati, images });
    clearFacets();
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
  // Older admin screens send no MRP, so drop an old MRP that a new, higher price has overtaken.
  if (changes.mrp === undefined && changes.price !== undefined && p.mrp > 0 && p.mrp < changes.price) p.mrp = undefined;
  const priceCheck = priceError({ price: changes.price ?? p.price, mrp: changes.mrp === undefined ? p.mrp : changes.mrp, priceVisible: changes.priceVisible ?? p.priceVisible });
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
  clearFacets();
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
    clearFacets();
    res.json({ ok: true });
  } catch { res.status(500).json({ message: 'Could not remove the product. Please try again.' }); }
});
module.exports = router;
module.exports.productQuery = productQuery;
/** Up to `limit` shop products for any of these crops (in-stock first), with public prices only. */
module.exports.productsForCrops = async (crops = [], limit = 4) => {
  const keys = crops.filter(key => CROP_KEYS.includes(key));
  if (!keys.length) return [];
  const found = await Product.find({ $or: keys.map(crop => productQuery({ crop }, false)) }).sort({ createdAt: -1 }).limit(40).lean();
  return found.sort((a, b) => (b.stock > 0) - (a.stock > 0)).slice(0, limit).map(p => publicView(p, false));
};

// One-click "add the shop's product list": server/data/catalogue.json + photos in server/data/catalogue/.
// Products already in the shop (same name, ignoring the crop in brackets and spacing) are skipped,
// so pressing the button again never makes duplicates.
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const { Product } = require('../models');
const { storeImages } = require('./product-images');

const DATA = path.join(__dirname, '../data/catalogue.json');
const PHOTOS = path.join(__dirname, '../data/catalogue');
const STOCK = 10;
const CATEGORY_GU = require('../data/product-gu.json');
const UNIT_GU = unit => unit.replace(/(\d+(?:\.\d+)?)\s*L\b/i, '$1 લિટર').replace(/(\d+)\s*ml\b/i, '$1 મિલી').replace(/(\d+)\s*kg\b/i, '$1 કિલો').replace(/(\d+)\s*g\b/i, '$1 ગ્રામ').replace(/^pack$/, 'પેક');
const key = name => String(name).toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '');
const catalogue = () => JSON.parse(fs.readFileSync(DATA, 'utf8'));

async function missing() {
  const existing = new Set((await Product.find({ isDeleted: { $ne: true } }).select('name').lean()).map(p => key(p.name)));
  return catalogue().filter(item => !existing.has(key(item.name)));
}

async function photoFor(item) {
  if (!item.image) return [];
  const buffer = fs.readFileSync(path.join(PHOTOS, path.basename(item.image)));
  if (process.env.UPLOAD_STORAGE === 'mongodb') return storeImages([{ buffer, mimetype: 'image/jpeg' }]);
  // Disk storage (local development): copy into the uploads folder like a normal upload.
  const filename = Date.now() + '-' + randomUUID().slice(0, 8) + '.jpg';
  fs.writeFileSync(path.join(require('../upload-directory'), filename), buffer);
  return storeImages([{ filename }]);
}

async function importAll() {
  const added = [];
  for (const item of await missing()) {
    const images = await photoFor(item);
    const product = await Product.create({
      name: item.name, nameGu: item.nameGu, category: item.category, categoryGu: CATEGORY_GU[item.category] || '',
      unit: item.unit, unitGu: UNIT_GU(item.unit), description: item.description || '', stock: STOCK, price: 0, images,
    });
    added.push(product.name);
  }
  return added;
}

// Runs once per database at start-up (marked done in the Counter collection), so the product list goes live
// without anyone pressing the button. Products the shop deletes later are never re-added by this.
const ONCE = 'catalogue-import-2026-11';
async function importOnce() {
  const { Counter } = require('../models');
  const claimed = await Counter.findOneAndUpdate({ _id: ONCE }, { $setOnInsert: { seq: 1 } }, { upsert: true, new: false });
  if (claimed) return null; // already done before
  try { return await importAll(); }
  catch (error) { await Counter.deleteOne({ _id: ONCE }); throw error; } // allow a retry on the next start
}

module.exports = { catalogue, missing, importAll, importOnce, key };

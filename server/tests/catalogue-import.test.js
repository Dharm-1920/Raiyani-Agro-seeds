// The one-click product list import, using in-memory doubles (no MongoDB).
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { Product, ProductImage } = require('../models');
const catalogueImport = require('../services/catalogue-import');

let shop, stored;
Product.find = () => ({ select: () => ({ lean: async () => shop.map(p => ({ name: p.name })) }) });
Product.create = async data => { shop.push(data); return data; };
ProductImage.create = async data => { stored.push(data); return data; };
beforeEach(() => { process.env.UPLOAD_STORAGE = 'mongodb'; stored = []; shop = [{ name: 'Challenger' }, { name: 'akshay vipul' }]; });

test('start-up import runs only once per database, even after products are deleted', async () => {
  const { Counter } = require('../models');
  const marks = new Set();
  Counter.findOneAndUpdate = async ({ _id }) => { const before = marks.has(_id) ? { _id } : null; marks.add(_id); return before; };
  Counter.deleteOne = async ({ _id }) => { marks.delete(_id); };
  shop = [];
  assert.equal((await catalogueImport.importOnce()).length, 53);
  shop = []; // the shop removes everything later
  assert.equal(await catalogueImport.importOnce(), null, 'never re-adds on later starts');
  assert.equal(shop.length, 0);
});

test('the list is valid: every product has a name, Gujarati name, category and unit; photos exist', () => {
  const list = catalogueImport.catalogue();
  assert.equal(list.length, 53);
  for (const item of list) {
    assert.ok(item.name && item.nameGu && item.category && item.unit, item.name);
    if (item.image) assert.ok(require('fs').existsSync(require('path').join(__dirname, '../data/catalogue', item.image)), item.image);
  }
  assert.equal(list.filter(item => item.image).length, 41);
});

test('import adds only missing products, with photo, stock 10 and Gujarati category, and never duplicates', async () => {
  assert.equal((await catalogueImport.missing()).length, 51, 'existing names are skipped, ignoring case and the crop in brackets');
  const added = await catalogueImport.importAll();
  assert.equal(added.length, 51);
  const challengerCount = shop.filter(p => catalogueImport.key(p.name) === 'challenger').length;
  assert.equal(challengerCount, 1);
  const belly = shop.find(p => p.name === 'Belly-B');
  assert.equal(belly.stock, 10);
  assert.equal(belly.category, 'Micronutrient Fertilizers');
  assert.equal(belly.categoryGu, 'સૂક્ષ્મ પોષક ખાતર');
  assert.equal(belly.unitGu, '1 કિલો');
  assert.equal(belly.images.length, 1);
  assert.equal(stored.length, 41 - 2, 'one stored photo per new product that has a photo');
  assert.equal((await catalogueImport.importAll()).length, 0, 'a second press adds nothing');
});

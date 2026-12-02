// Blog (admin-only management, published-only reading, safe HTML), online prices and shop filters.
// Uses in-memory model doubles (no MongoDB).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const { Product, User, BlogPost } = require('../models');
const { sanitizeHtml } = require('../services/safe-html');
const admin = { _id: '000000000000000000000003', role: 'admin' };
const shopper = { _id: '000000000000000000000001', role: 'user' };
User.findById = id => ({ select: () => { const user = [admin, shopper].find(u => u._id === id); const result = Promise.resolve(user); result.lean = async () => user; return result; } });
const hidden = { _id: '000000000000000000000020', name: 'Jeera seed', price: 450, mrp: 500, priceVisible: false, isActive: true, isDeleted: false, stock: 3 };
const shown = { ...hidden, _id: '000000000000000000000021', priceVisible: true };
Product.findById = id => ({ lean: async () => [hidden, shown].find(p => p._id === id) || null, catch: () => null });
let blogQuery;
const chain = items => ({ select: () => chain(items), sort: () => chain(items), limit: () => chain(items), lean: async () => items });
BlogPost.find = (q = {}) => { blogQuery = q; return chain([{ _id: 'b1', slug: 'jeera', title: 'Jeera', status: q.status || 'draft' }]); };
let server, base;
before(async () => {
  process.env.JWT_SECRET = 'test-session-secret';
  const app = express(); app.use(express.json()); app.use((req, res, next) => { req.cookies = {}; next(); });
  app.use('/api/products', require('../routes/products'));
  app.use('/api/blog', require('../routes/blog').publicRouter);
  app.use('/api/admin/blog', require('../routes/blog').adminRouter);
  server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
});
after(() => server.close());
const call = (path, actor, { method = 'GET', body } = {}) => fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(actor ? { Authorization: 'Bearer ' + jwt.sign({ id: actor._id }, process.env.JWT_SECRET) } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });

test('blog management requires an administrator on the server', async () => {
  assert.equal((await call('/api/admin/blog')).status, 401, 'signed out');
  assert.equal((await call('/api/admin/blog', shopper)).status, 403, 'customer');
  assert.equal((await call('/api/admin/blog', shopper, { method: 'POST', body: { title: 'x' } })).status, 403);
  assert.equal((await call('/api/admin/blog/000000000000000000000099', shopper, { method: 'DELETE' })).status, 403);
  assert.equal((await call('/api/admin/blog', admin)).status, 200, 'administrator');
});
test('customers only ever get published posts', async () => {
  const r = await call('/api/blog?category=pest-control&crop=jeera');
  assert.equal(r.status, 200);
  assert.equal(blogQuery.status, 'published');
  assert.ok(blogQuery.publishedAt.$lte instanceof Date, 'future-dated posts stay hidden');
  assert.equal(blogQuery.category, 'pest-control'); assert.equal(blogQuery.crops, 'jeera');
  await call('/api/blog?category=<script>&crop=$ne'); assert.equal(blogQuery.category, undefined); assert.equal(blogQuery.crops, undefined);
});
test('post HTML keeps simple formatting and removes anything that could run code', () => {
  const html = sanitizeHtml('<h2 onclick="x()">Sow</h2><p style="color:red">Use <b>good</b> seed<script>alert(1)</script></p><img src=x onerror=alert(1)><a href="javascript:alert(1)">bad</a><a href="/shop?crop=jeera&amp;x=1">shop</a><iframe src="//evil"></iframe>');
  assert.equal(html, '<h2>Sow</h2><p>Use <strong>good</strong> seed</p><a>bad</a><a href="/shop?crop=jeera&amp;x=1">shop</a>');
  assert.equal(sanitizeHtml('<a href="https://example.com">x</a>'), '<a href="https://example.com" target="_blank" rel="noopener noreferrer">x</a>');
  assert.equal(sanitizeHtml('<a href="jav&#x61;script:alert(1)">x</a>'), '<a>x</a>');
  assert.equal(sanitizeHtml('a < b & c'), 'a &lt; b &amp; c');
});
test('a price is public only when the shop ticked "Show price online"', async () => {
  const off = await (await call('/api/products/' + hidden._id)).json();
  assert.equal(off.price, undefined); assert.equal(off.mrp, undefined);
  const on = await (await call('/api/products/' + shown._id)).json();
  assert.equal(on.price, 450); assert.equal(on.mrp, 500);
  const forAdmin = await (await call('/api/products/' + hidden._id, admin)).json();
  assert.equal(forAdmin.price, 450, 'counter billing still sees prices');
});
test('product prices must be numbers, not above MRP, and present before showing online', async () => {
  const post = body => call('/api/products', admin, { method: 'POST', body: { name: 'Seed', category: 'Seeds', stock: 1, ...body } });
  for (const body of [{ price: 'abc' }, { price: 600, mrp: 500 }, { mrp: -1 }, { priceVisible: true }, { priceVisible: 'true', price: 0 }]) {
    const r = await post(body); assert.equal(r.status, 400, JSON.stringify(body));
  }
  assert.equal((await call('/api/products', shopper, { method: 'POST', body: { name: 'x', category: 'Seeds' } })).status, 403);
});
test('search and filters work in Gujarati and English and ignore unknown values', () => {
  const { productQuery } = require('../routes/products');
  const text = JSON.stringify(productQuery({ search: 'જીરું' }, false), (k, v) => v instanceof RegExp ? v.source : v);
  assert.match(text, /"crops":\{"\$in":\["jeera"\]\}/, 'Gujarati crop word finds products tagged jeera');
  assert.ok(text.includes(String.raw`\\bjeera\\b`), 'and older products with "jeera" in the English name');
  const q = productQuery({ crop: 'dhana', brand: 'UPL', pack: '5 kg', inStock: '1', ids: '000000000000000000000020,bad' }, false);
  const flat = JSON.stringify(q, (k, v) => v instanceof RegExp ? v.source : v);
  assert.match(flat, /"stock":\{"\$gt":0\}/); assert.match(flat, /"isActive":true/); assert.match(flat, /\^UPL\$/); assert.match(flat, /"\$in":\["000000000000000000000020"\]/);
  assert.doesNotMatch(JSON.stringify(productQuery({ crop: 'not-a-crop' }, false)), /crops/);
});
test('blog pages get their own title and link preview in the HTML', () => {
  const { withMeta } = require('../frontend');
  const html = withMeta('<html><head><title>Shop</title><meta name="description" content="x" /><meta property="og:title" content="Shop" /></head></html>', { title: 'Jeera "tips"', description: 'Sow <early>', url: 'https://s/blog/jeera', image: 'https://s/a.jpg' });
  assert.match(html, /<title>Jeera &quot;tips&quot;<\/title>/);
  assert.match(html, /<meta property="og:title" content="Jeera &quot;tips&quot;" \/>/);
  assert.match(html, /<meta property="og:image" content="https:\/\/s\/a.jpg" \/>/);
  assert.match(html, /content="Sow &lt;early&gt;"/);
});

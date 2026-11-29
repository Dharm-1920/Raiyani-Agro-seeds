// Enquiry carts and customer IDs, using in-memory model doubles (no MongoDB).
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const models = require('../models');
const { Enquiry, Product, User, Counter } = models;
const notifications = require('../services/notifications');
const { parseCustomerCode, customerCode, publicUser } = require('../services/identity');
const enquiries = require('../services/enquiries');

const pump = { _id: '000000000000000000000020', name: 'AGRICULTURAL PUMP', nameGu: 'કૃષિ પંપ', category: 'Tools', images: ['/uploads/p.jpg'], isActive: true, stock: 5 };
let saved, counters, sent, lastFilter;
Counter.findOneAndUpdate = async ({ _id }) => { counters[_id] = (counters[_id] || 0) + 1; return { seq: counters[_id] }; };
Product.find = async q => [pump].filter(p => q._id.$in.includes(p._id));
Enquiry.create = async data => { saved = { _id: '000000000000000000000099', status: 'pending', ...data }; return saved; };
Enquiry.findOneAndUpdate = async (q, u) => (saved && saved.status === q.status ? (Object.assign(saved, u.$set), saved) : null);
Enquiry.find = q => { lastFilter = q; return { sort: () => ({ limit: () => ({ lean: async () => (saved ? [saved] : []) }) }) }; };
User.findOneAndUpdate = async (q, u) => ({ _id: q._id, ...u.$set });
notifications.send = async (...args) => { sent.push(args); };
beforeEach(() => { saved = null; counters = {}; sent = []; lastFilter = null; });

test('customer codes format and parse', () => {
  assert.equal(customerCode(1001), 'RAS-1001');
  for (const value of ['RAS-1001', 'ras1001', ' 1001 ', 'Ras - 1001']) assert.equal(parseCustomerCode(value), 1001);
  assert.equal(parseCustomerCode('abc'), null);
  assert.equal(publicUser({ _id: 'x', customerId: 1005, name: 'A' }).customerCode, 'RAS-1005');
});

test('an enquiry stores the cart from the database and gives an old account its customer ID', async () => {
  const user = { _id: '000000000000000000000001', name: 'Dharm Raiyani', phone: '+919925021235', email: 'd@example.com' };
  const result = await enquiries.createEnquiry(user, { items: [{ productId: pump._id, qty: 2 }, { productId: pump._id, qty: 1 }], place: 'Gondal' });
  assert.equal(result.code, 'ENQ-1');
  assert.equal(result.customerCode, 'RAS-1001');
  assert.equal(saved.items.length, 1);
  assert.deepEqual({ name: saved.items[0].name, category: saved.items[0].category, qty: saved.items[0].qty }, { name: 'AGRICULTURAL PUMP', category: 'Tools', qty: 3 });
  assert.equal(saved.place, 'Gondal');
  assert.equal(saved.phone, '+919925021235');
});

test('bad carts are rejected', async () => {
  const user = { _id: '000000000000000000000001', customerId: 1001, name: 'A' };
  await assert.rejects(enquiries.createEnquiry(user, { items: [] }), e => e.status === 400);
  await assert.rejects(enquiries.createEnquiry(user, { items: [{ productId: pump._id, qty: 0 }] }), e => e.status === 400);
  await assert.rejects(enquiries.createEnquiry(user, { items: [{ productId: 'nope', qty: 1 }] }), e => e.status === 400);
  await assert.rejects(enquiries.createEnquiry(user, { items: [{ productId: '000000000000000000000021', qty: 1 }] }), e => e.status === 409);
});

test('customers cannot ask for more than is in stock', async () => {
  const user = { _id: '000000000000000000000001', customerId: 1001, name: 'A' };
  await assert.rejects(enquiries.createEnquiry(user, { items: [{ productId: pump._id, qty: 6 }] }), e => e.status === 409 && /Only 5 × AGRICULTURAL PUMP/.test(e.message) && e.stock[pump._id] === 5);
  assert.equal(saved, null);
  assert.equal((await enquiries.createEnquiry(user, { items: [{ productId: pump._id, qty: 5 }] })).items[0].qty, 5);
});

test('admin search understands customer IDs and enquiry numbers', async () => {
  await enquiries.listForAdmin({ q: 'RAS-1001', status: 'pending' });
  assert.equal(lastFilter.status, 'pending');
  assert.ok(lastFilter.$or.some(c => c.customerId === 1001));
  await enquiries.listForAdmin({ q: 'enq-7' });
  assert.ok(lastFilter.$or.some(c => c.number === 7));
  await enquiries.listForAdmin({ q: 'a.*b' });
  assert.ok(lastFilter.$or.every(c => !('customerId' in c)));
});

Enquiry.findOne = async q => (saved && saved.status === q.status ? { ...saved, items: saved.items.map(i => ({ ...i })) } : null);

test('approving needs an agreed price for every product; the total includes delivery and the customer is notified', async () => {
  await enquiries.createEnquiry({ _id: '000000000000000000000001', customerId: 1001, name: 'A' }, { items: [{ productId: pump._id, qty: 2 }] });
  const admin = { _id: '000000000000000000000003' };
  await assert.rejects(enquiries.decide(saved._id, admin, { status: 'maybe' }), e => e.status === 400);
  await assert.rejects(enquiries.decide(saved._id, admin, { status: 'approved' }), e => e.status === 400 && /AGRICULTURAL PUMP/.test(e.message));
  await assert.rejects(enquiries.decide(saved._id, admin, { status: 'approved', prices: { [pump._id]: 0 } }), e => e.status === 400);
  await assert.rejects(enquiries.decide(saved._id, admin, { status: 'approved', prices: { [pump._id]: 1500 }, deliveryFee: -5 }), e => e.status === 400);
  assert.equal(saved.status, 'pending');
  const approved = await enquiries.decide(saved._id, admin, { status: 'approved', prices: { [pump._id]: '1499.999' }, deliveryFee: 50, note: 'Pickup Monday' });
  assert.equal(approved.status, 'approved');
  assert.equal(approved.items[0].price, 1500);
  assert.equal(approved.total, 3050);
  assert.equal(sent.length, 1);
  assert.match(sent[0][2].title, /ENQ-1 approved/);
  assert.match(sent[0][2].message, /₹3050/);
  await assert.rejects(enquiries.decide(saved._id, admin, { status: 'rejected' }), e => e.status === 409);
});

test('rejecting needs no prices', async () => {
  await enquiries.createEnquiry({ _id: '000000000000000000000001', customerId: 1001, name: 'A' }, { items: [{ productId: pump._id, qty: 1 }] });
  const rejected = await enquiries.decide(saved._id, { _id: '000000000000000000000003' }, { status: 'rejected', note: 'Out of season' });
  assert.equal(rejected.status, 'rejected');
  assert.match(sent[0][2].title, /not approved/);
});

// Razorpay automatic confirmation, using in-memory order doubles and a fake Razorpay API (no network, no money).
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { Order } = require('../models');
const razorpay = require('../services/razorpay');

process.env.RAZORPAY_KEY_ID = 'rzp_test_key';
process.env.RAZORPAY_KEY_SECRET = 'test_secret';
process.env.RAZORPAY_WEBHOOK_SECRET = 'hook_secret';
const sign = (secret, text) => crypto.createHmac('sha256', secret).update(text).digest('hex');
let order, calls;
const matches = (doc, q) => Object.entries(q).every(([k, v]) => v && typeof v === 'object'
  ? ('$in' in v ? v.$in.includes(doc[k]) : '$exists' in v ? (doc[k] !== undefined) === v.$exists : true)
  : String(doc[k]) === String(v));
Order.findOne = async q => (order && matches(order, q) ? { ...order } : null);
Order.findById = async () => ({ ...order });
Order.findOneAndUpdate = async (q, u) => { if (!order || !matches(order, q)) return null; Object.assign(order, u.$set); return { ...order }; };
const fakeApi = (payment = {}) => async (url, options) => {
  calls.push({ url: String(url), method: options.method, body: options.body && JSON.parse(options.body), auth: options.headers.Authorization });
  if (String(url).endsWith('/orders')) return { ok: true, json: async () => ({ id: 'order_RZP1' }) };
  return { ok: true, json: async () => ({ id: 'pay_1', order_id: 'order_RZP1', status: 'captured', amount: 33000, ...payment }) };
};
beforeEach(() => {
  calls = [];
  order = { _id: '000000000000000000000010', user: 'u1', paymentMethod: 'online', paymentStatus: 'pending', orderStatus: 'placed', totalAmount: 330, shipping: { name: 'Dharm', phone: '+919925021235' } };
});

test('checkout creates one Razorpay order for the exact total in paise and reuses it', async () => {
  const info = await razorpay.checkout(order, { email: 'd@example.com' }, { fetcher: fakeApi() });
  assert.equal(info.gatewayOrderId, 'order_RZP1');
  assert.equal(info.amount, 33000);
  assert.equal(info.keyId, 'rzp_test_key');
  assert.equal(calls[0].body.amount, 33000);
  assert.equal(calls[0].auth, 'Basic ' + Buffer.from('rzp_test_key:test_secret').toString('base64'));
  assert.equal(order.gatewayOrderId, 'order_RZP1');
  await razorpay.checkout(order, {}, { fetcher: fakeApi() });
  assert.equal(calls.length, 1, 'a second checkout reuses the saved Razorpay order');
});

test('a correctly signed browser result marks the order paid and confirmed', async () => {
  order.gatewayOrderId = 'order_RZP1';
  const body = { razorpay_order_id: 'order_RZP1', razorpay_payment_id: 'pay_1', razorpay_signature: sign('test_secret', 'order_RZP1|pay_1') };
  const updated = await razorpay.verifyFromBrowser(order, body, { fetcher: fakeApi() });
  assert.equal(updated.paymentStatus, 'paid');
  assert.equal(updated.orderStatus, 'confirmed');
  assert.equal(updated.transactionId, 'pay_1');
});

test('forged, mismatched or underpaid results never mark an order paid', async () => {
  order.gatewayOrderId = 'order_RZP1';
  await assert.rejects(razorpay.verifyFromBrowser(order, { razorpay_order_id: 'order_RZP1', razorpay_payment_id: 'pay_1', razorpay_signature: 'forged' }, { fetcher: fakeApi() }), e => e.status === 400);
  await assert.rejects(razorpay.verifyFromBrowser(order, { razorpay_order_id: 'order_OTHER', razorpay_payment_id: 'pay_1', razorpay_signature: sign('test_secret', 'order_OTHER|pay_1') }, { fetcher: fakeApi() }), e => e.status === 400);
  const body = { razorpay_order_id: 'order_RZP1', razorpay_payment_id: 'pay_1', razorpay_signature: sign('test_secret', 'order_RZP1|pay_1') };
  await assert.rejects(razorpay.verifyFromBrowser(order, body, { fetcher: fakeApi({ amount: 100 }) }), e => e.status === 409);
  await assert.rejects(razorpay.verifyFromBrowser(order, body, { fetcher: fakeApi({ status: 'failed' }) }), e => e.status === 409);
  assert.equal(order.paymentStatus, 'pending');
});

test('webhooks are checked against the raw body and confirm payment once', async () => {
  order.gatewayOrderId = 'order_RZP1';
  const event = { event: 'payment.captured', payload: { payment: { entity: { id: 'pay_9', order_id: 'order_RZP1', amount: 33000 } } } };
  const raw = JSON.stringify(event);
  assert.equal(razorpay.validWebhook(raw, sign('hook_secret', raw)), true);
  assert.equal(razorpay.validWebhook(raw, sign('wrong', raw)), false);
  assert.equal(razorpay.validWebhook(raw + ' ', sign('hook_secret', raw)), false);
  assert.equal((await razorpay.handleWebhook(event)).paymentStatus, 'paid');
  assert.equal((await razorpay.handleWebhook(event)).transactionId, 'pay_9', 'a repeated webhook changes nothing');
  assert.equal(await razorpay.handleWebhook({ event: 'payment.failed', payload: event.payload }), null);
});

test('a payment that arrives after cancellation is flagged for refund, not reopened', async () => {
  order.gatewayOrderId = 'order_RZP1'; order.orderStatus = 'cancelled';
  const updated = await razorpay.markPaid({ gatewayOrderId: 'order_RZP1', paymentId: 'pay_2', amount: 33000 });
  assert.equal(updated.paymentStatus, 'paid');
  assert.equal(updated.orderStatus, 'cancelled');
  assert.equal(updated.refundStatus, 'pending_review');
});

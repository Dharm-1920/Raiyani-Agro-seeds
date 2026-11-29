// Razorpay payment gateway: payments are confirmed automatically.
//   1. When a customer chooses "Pay online", a Razorpay order is created for the exact order total.
//   2. The Razorpay window (UPI, cards, net banking, wallets) runs in the customer's browser.
//   3. On success the browser sends Razorpay's signed result; the signature is checked with the secret key
//      and the order is marked paid. Razorpay's webhook does the same if the browser was closed.
// Settings (Render → Environment): RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET.
// Without the key id and secret the "Pay online" option is simply hidden.
const crypto = require('crypto');
const { Order } = require('../models');

const keyId = () => String(process.env.RAZORPAY_KEY_ID || '').trim();
const keySecret = () => String(process.env.RAZORPAY_KEY_SECRET || '').trim();
const configured = () => Boolean(keyId() && keySecret());
const paise = rupees => Math.round(Number(rupees) * 100);
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };

function sameSignature(expected, given) {
  const a = Buffer.from(String(expected)), b = Buffer.from(String(given || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const hmac = (secret, text) => crypto.createHmac('sha256', secret).update(text).digest('hex');
// Result sent by the Razorpay window after a successful payment.
const validPaymentSignature = ({ razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = {}) =>
  Boolean(orderId && paymentId && signature && keySecret()) && sameSignature(hmac(keySecret(), `${orderId}|${paymentId}`), signature);
// Webhook calls from Razorpay's servers (checked against the raw request body).
const validWebhook = (rawBody, signature) => {
  const secret = String(process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  return Boolean(secret && signature) && sameSignature(hmac(secret, rawBody), signature);
};

async function request(path, { method = 'GET', body, fetcher = global.fetch } = {}) {
  const response = await fetcher('https://api.razorpay.com/v1' + path, {
    method, signal: AbortSignal.timeout(15000),
    headers: { Authorization: 'Basic ' + Buffer.from(`${keyId()}:${keySecret()}`).toString('base64'), 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }).catch(() => null);
  if (!response?.ok) fail(502, 'Online payment is not available right now. Please try again or choose cash on delivery.');
  return response.json();
}

/** Details the browser needs to open the Razorpay window for this order (creates the Razorpay order once). */
async function checkout(order, user, { fetcher } = {}) {
  if (!configured()) fail(503, 'Online payment is not set up. Choose another payment method.');
  let gatewayOrderId = order.gatewayOrderId;
  if (!gatewayOrderId) {
    const created = await request('/orders', { method: 'POST', fetcher, body: { amount: paise(order.totalAmount), currency: 'INR', receipt: String(order._id), notes: { order_id: String(order._id) } } });
    gatewayOrderId = created.id;
    // Only the first Razorpay order is kept, so retries reuse it.
    const saved = await Order.findOneAndUpdate({ _id: order._id, gatewayOrderId: { $exists: false } }, { $set: { gateway: 'razorpay', gatewayOrderId } }, { new: true });
    if (!saved) gatewayOrderId = (await Order.findById(order._id))?.gatewayOrderId || gatewayOrderId;
  }
  return {
    keyId: keyId(), gatewayOrderId, amount: paise(order.totalAmount), currency: 'INR',
    name: process.env.SHOP_UPI_NAME || 'Raiyani Agro Seeds', description: 'Order #' + String(order._id).slice(-8).toUpperCase(),
    prefill: { name: order.shipping?.name || user?.name || '', email: user?.email || '', contact: order.shipping?.phone || user?.phone || '' },
  };
}

/** Marks the order paid once; a payment that arrives after cancellation is flagged for a refund instead. */
async function markPaid({ gatewayOrderId, paymentId, amount }) {
  const order = await Order.findOne({ gatewayOrderId, paymentMethod: 'online' });
  if (!order) return null;
  if (order.paymentStatus === 'paid' || order.paymentStatus === 'refunded') return order;
  if (amount !== undefined && Number(amount) !== paise(order.totalAmount)) fail(409, 'Payment amount does not match the order.');
  const cancelled = order.orderStatus === 'cancelled';
  return Order.findOneAndUpdate(
    { _id: order._id, gatewayOrderId, paymentStatus: { $in: ['pending', 'failed'] } },
    { $set: { paymentStatus: 'paid', transactionId: paymentId, paymentVerifiedAt: new Date(), ...(cancelled ? { refundStatus: 'pending_review' } : { orderStatus: order.orderStatus === 'placed' ? 'confirmed' : order.orderStatus }) } },
    { new: true },
  ).then(updated => updated || Order.findById(order._id));
}

/** Browser callback: checks Razorpay's signature (and, when reachable, the payment status) before marking paid. */
async function verifyFromBrowser(order, body, { fetcher } = {}) {
  if (!order?.gatewayOrderId || body?.razorpay_order_id !== order.gatewayOrderId) fail(400, 'This payment does not belong to this order.');
  if (!validPaymentSignature(body)) fail(400, 'Payment could not be verified. If money was deducted, it will be confirmed automatically or refunded by Razorpay.');
  const payment = await request('/payments/' + encodeURIComponent(body.razorpay_payment_id), { fetcher }).catch(() => null);
  if (payment && (payment.order_id !== order.gatewayOrderId || !['authorized', 'captured'].includes(payment.status))) fail(409, 'Payment is not complete yet.');
  return markPaid({ gatewayOrderId: order.gatewayOrderId, paymentId: body.razorpay_payment_id, amount: payment?.amount });
}

/** Razorpay webhook: "payment.captured" or "order.paid". */
async function handleWebhook(event) {
  const payment = event?.payload?.payment?.entity;
  if (!['payment.captured', 'order.paid'].includes(event?.event) || !payment?.order_id) return null;
  return markPaid({ gatewayOrderId: payment.order_id, paymentId: payment.id, amount: payment.amount });
}

module.exports = { configured, checkout, verifyFromBrowser, handleWebhook, markPaid, validPaymentSignature, validWebhook, paise };

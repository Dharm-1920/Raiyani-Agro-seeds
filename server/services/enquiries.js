// Enquiry carts: customers send a list of products; the shop approves or rejects it.
const { isValidObjectId } = require('mongoose');
const { Enquiry, Product, User, nextNumber, nextCustomerId } = require('../models');
const { customerCode, parseCustomerCode } = require('./identity');
const notices = require('./notifications');

const enquiryCode = number => 'ENQ-' + number;
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
// Accepts "ENQ-12", "enq12" or "12".
const parseEnquiryCode = value => { const match = /^\s*(?:enq\s*-?\s*)?(\d{1,9})\s*$/i.exec(String(value ?? '')); return match ? Number(match[1]) : null; };

function view(enquiry) {
  const e = typeof enquiry.toObject === 'function' ? enquiry.toObject() : enquiry;
  return { ...e, code: enquiryCode(e.number), customerCode: customerCode(e.customerId) };
}

async function createEnquiry(user, body = {}) {
  const lines = Array.isArray(body.items) ? body.items : [];
  if (!lines.length) fail(400, 'Your cart is empty.');
  if (lines.length > 100) fail(400, 'Send at most 100 products in one enquiry.');
  const wanted = new Map();
  for (const line of lines) {
    const qty = Number(line?.qty);
    if (!isValidObjectId(line?.productId) || !Number.isSafeInteger(qty) || qty < 1 || qty > 10000) fail(400, 'Use whole-number quantities between 1 and 10000.');
    wanted.set(String(line.productId), Math.min(10000, (wanted.get(String(line.productId)) || 0) + qty));
  }
  const products = await Product.find({ _id: { $in: [...wanted.keys()] }, isActive: true, isDeleted: { $ne: true } });
  if (!products.length) fail(409, 'These products are no longer available. Refresh the shop and try again.');
  // Customers can only ask for what is in stock right now.
  const short = products.filter(p => wanted.get(String(p._id)) > Math.max(0, Math.floor(Number(p.stock) || 0)));
  if (short.length) {
    const error = Object.assign(new Error(`Only ${short.map(p => `${Math.max(0, Math.floor(Number(p.stock) || 0))} × ${p.name}`).join(', ')} available. Your cart has been updated.`), { status: 409 });
    error.stock = Object.fromEntries(products.map(p => [String(p._id), Math.max(0, Math.floor(Number(p.stock) || 0))]));
    throw error;
  }
  const items = products.map(p => ({ product: p._id, name: p.name, nameGu: p.nameGu || '', category: p.category || '', image: p.images?.[0] || '', qty: wanted.get(String(p._id)) }));
  // Accounts made before customer IDs existed get one now.
  let customerId = user.customerId;
  if (!customerId) {
    customerId = await nextCustomerId();
    const updated = await User.findOneAndUpdate({ _id: user._id, customerId: { $exists: false } }, { $set: { customerId } }, { new: true });
    customerId = updated?.customerId || (await User.findById(user._id).select('customerId'))?.customerId || customerId;
  }
  const enquiry = await Enquiry.create({
    number: await nextNumber('enquiry'), user: user._id, customerId,
    name: text(body.name, 120) || user.name, phone: user.phone || user.phoneLogin || '', email: user.email || '',
    place: text(body.place, 120), items,
  });
  return view(enquiry);
}

async function listForAdmin({ status, q } = {}) {
  const filter = {};
  if (['pending', 'approved', 'rejected', 'ordered'].includes(status)) filter.status = status;
  const term = text(q, 80);
  if (term) {
    const id = /^\s*ras/i.test(term) ? parseCustomerCode(term) : null;
    const number = /^\s*enq/i.test(term) ? parseEnquiryCode(term) : null;
    const plain = /^\d+$/.test(term) ? Number(term) : null;
    const pattern = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      ...(id ? [{ customerId: id }] : []), ...(number ? [{ number }] : []),
      ...(plain ? [{ customerId: plain }, { number: plain }] : []),
      { name: pattern }, { phone: pattern }, { email: pattern }, { place: pattern }, { 'items.name': pattern },
    ];
  }
  return (await Enquiry.find(filter).sort({ createdAt: -1 }).limit(200).lean()).map(view);
}

const money = value => Math.round(Number(value) * 100) / 100;
async function decide(id, admin, body = {}) {
  if (!isValidObjectId(id)) fail(400, 'Invalid enquiry.');
  const status = body.status;
  if (!['approved', 'rejected'].includes(status)) fail(400, 'Choose approve or reject.');
  const set = { status, note: text(body.note, 500), decidedAt: new Date(), decidedBy: admin._id };
  if (status === 'approved') {
    // Approving sets the agreed price of every product, so the customer can pay that amount.
    const current = await Enquiry.findOne({ _id: id, status: 'pending' });
    if (!current) fail(409, 'This enquiry was already answered. Refresh the list.');
    const prices = body.prices && typeof body.prices === 'object' ? body.prices : {};
    const items = current.items.map(item => {
      const price = money(prices[String(item.product)]);
      if (!Number.isFinite(price) || price <= 0 || price > 10000000) fail(400, `Enter a price above ₹0 for ${item.name}.`);
      return { ...(item.toObject?.() || item), price };
    });
    const deliveryFee = body.deliveryFee === undefined || body.deliveryFee === '' ? 0 : money(body.deliveryFee);
    if (!Number.isFinite(deliveryFee) || deliveryFee < 0 || deliveryFee > 100000) fail(400, 'Enter a delivery charge between ₹0 and ₹1,00,000.');
    Object.assign(set, { items, deliveryFee, total: money(items.reduce((sum, i) => sum + i.price * i.qty, 0) + deliveryFee) });
  }
  const enquiry = await Enquiry.findOneAndUpdate({ _id: id, status: 'pending' }, { $set: set }, { new: true });
  if (!enquiry) fail(409, 'This enquiry was already answered. Refresh the list.');
  const code = enquiryCode(enquiry.number);
  const approved = status === 'approved';
  await notices.safely(() => notices.send(enquiry.user, `enquiry:${enquiry._id}:${status}`, {
    type: 'enquiry', link: approved ? '/payments' : '/orders',
    title: approved ? `Enquiry ${code} approved` : `Enquiry ${code} not approved`,
    titleGu: approved ? `પૂછપરછ ${code} મંજૂર` : `પૂછપરછ ${code} મંજૂર નથી`,
    message: (approved ? `The shop has approved your enquiry. Total ₹${enquiry.total}. Tap to pay now.` : 'The shop could not accept this enquiry.') + (enquiry.note ? ' ' + enquiry.note : ''),
    messageGu: (approved ? `દુકાને તમારી પૂછપરછ મંજૂર કરી છે. કુલ ₹${enquiry.total}. હમણાં ચૂકવવા ટેપ કરો.` : 'દુકાન આ પૂછપરછ સ્વીકારી શકી નથી.') + (enquiry.note ? ' ' + enquiry.note : ''),
  }));
  return view(enquiry);
}

module.exports = { enquiryCode, parseEnquiryCode, view, createEnquiry, listForAdmin, decide };

const router = require('express').Router();
const { configured, checkoutData } = require('../services/payments');
const razorpay = require('../services/razorpay');
const { cancelOrder } = require('../services/cancellation');
const { Order, Product } = require('../models');
const { protect } = require('../middleware');
const notices = require('../services/notifications');
router.use(protect);
async function restock(items, reservationId) {
  const quantities = new Map();
  for (const item of items) quantities.set(String(item.product), (quantities.get(String(item.product)) || 0) + item.qty);
  for (const [product, qty] of quantities) await Product.updateOne({ _id: product, cancellationRestocks: { $ne: reservationId } }, { $inc: { stock: qty }, $addToSet: { cancellationRestocks: reservationId } });
}

// Create order: prices always come from the database, stock is decremented atomically
router.post('/', (req, res) => placeOrder(req, res));
// Shared by website checkout and by paying for an approved enquiry.
//   quote: { prices: Map(productId -> agreed unit price), shippingFee, reservationId, onCreated(order) }
// With a quote, the shop's agreed prices and delivery fee are used instead of the catalogue prices.
async function placeOrder(req, res, quote = null) {
  const taken = []; let saved; const reservationId = quote?.reservationId || new (require('mongoose').Types.ObjectId)();
  try {
  if (req.body.accountId && String(req.body.accountId) !== String(req.user._id)) return res.status(403).json({ message: 'Your account changed. Please reload checkout.' });
  const { items, paymentMethod } = req.body;
  let shipping = req.body.shipping;
  if (req.body.addressId !== undefined) {
    const { bookFor, shippingOf } = require('../services/address-book');
    const book = bookFor(req.user);
    if (req.body.addressBookVersion !== book.version) return res.status(409).json({ message: 'Your addresses changed. Refresh checkout and choose an address again.' });
    const address = book.addresses.find(a => a._id === req.body.addressId);
    if (!address) return res.status(404).json({ message: 'Address not found.' });
    shipping = shippingOf(address);
  }
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ message: 'Cart is empty' });
  if (items.length > 100 || items.some(it => !it || !Number.isSafeInteger(Number(it.qty)) || Number(it.qty) <= 0 || Number(it.qty) > 10000)) return res.status(400).json({ message: 'Use whole-number quantities between 1 and 10000.' });
  if (!shipping || !shipping.name || !shipping.phone || !shipping.address) return res.status(400).json({ message: 'Shipping details required' });
  const { normalizePhone } = require('../services/identity');
  const invoicePhone = normalizePhone(shipping.phone);
  if (req.body.invoiceWhatsApp && !invoicePhone) return res.status(400).json({ message: 'Enter a valid WhatsApp phone number with country code.' });
  if (!['cod', 'upi', 'online'].includes(paymentMethod)) return res.status(400).json({ message: 'Invalid payment method' });
  if (paymentMethod === 'upi' && !configured()) return res.status(400).json({ message: 'UPI QR payment is not configured. Use Cash on Delivery.' });
  if (paymentMethod === 'online' && !razorpay.configured()) return res.status(400).json({ message: 'Online payment is not set up. Choose another payment method.' });
  const lines = [];
  for (const it of items) {
    const qty = Math.floor(Number(it.qty));
    const agreed = quote ? quote.prices.get(String(it.productId)) : undefined;
    if (quote && !(agreed > 0)) { await restock(taken, reservationId); return res.status(409).json({ message: 'This item has no agreed price. Contact the shop.' }); }
    const p = qty > 0 && await Product.findOneAndUpdate(
      { _id: it.productId, isActive: true, isDeleted: { $ne: true }, ...(quote ? {} : { price: { $gt: 0 } }), stock: { $gte: qty } }, { $inc: { stock: -qty } }, { new: true }).catch(() => null);
    if (!p) { await restock(taken, reservationId); return res.status(409).json({ message: 'An item is out of stock or unavailable' }); }
    taken.push({ product: p._id, qty });
    lines.push({ product: p._id, name: p.name, nameGu: p.nameGu, price: quote ? agreed : p.price, qty });
  }
  const itemsTotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const shippingFee = quote ? Math.max(0, Number(quote.shippingFee) || 0) : itemsTotal >= 500 ? 0 : 40;
  const order = await Order.create({
    _id: reservationId, user: req.user._id, items: lines, shipping, itemsTotal, shippingFee,
    totalAmount: itemsTotal + shippingFee, paymentMethod,
    orderStatus: paymentMethod === 'cod' ? 'confirmed' : 'placed',
    adminNoticePending: true,
    invoiceNoticePending: true, invoiceEmail: req.user.email,
    invoiceLanguage: req.body.invoiceLanguage === 'gu' ? 'gu' : 'en',
    invoiceWhatsApp: req.body.invoiceWhatsApp === true,
    invoicePhone: invoicePhone || undefined,
  });
  saved = order;
  if (quote?.onCreated) await quote.onCreated(order);
  // Online orders get the Razorpay window details; if Razorpay cannot be reached the order is cancelled and stock returned.
  const response = paymentMethod === 'upi' ? await checkoutData(order) : paymentMethod === 'online' ? { order, razorpay: await razorpay.checkout(order, req.user) } : { order };
  await notices.safely(() => notices.processOrderNotifications(order));
  res.status(201).json(response);
  } catch(e) {
    console.error('Order creation failed:', e.message);
    try { if (saved) await cancelOrder(saved._id, req.user); else if (taken.length) await restock(taken, reservationId); } catch { return res.status(503).json({ message: 'Order could not finish. Please contact the shop before retrying.' }); }
    res.status(e.status || 500).json({ message: e.status ? e.message : 'Order could not be created. Please try again.' });
  }
}
router.placeOrder = placeOrder;
router.get('/:id/qr', async (req, res) => {
  try {
    const order=await Order.findOne({_id:req.params.id,user:req.user._id,paymentMethod:'upi'});
    if(!order)return res.status(404).json({message:'Order not found'});
    if(!['placed','confirmed'].includes(order.orderStatus) || order.paymentStatus==='refunded')return res.status(409).json({message:'This order cannot be paid.'});
    if(order.paymentStatus==='paid')return res.status(409).json({message:'This order is already paid.'});
    res.json(await checkoutData(order));
  }catch(e){res.status(e.status || 503).json({message:e.status?e.message:'QR could not be generated. Please retry.'});}
});
// Open (or reopen) the Razorpay window for an unpaid online order.
router.get('/:id/razorpay', async (req, res) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id, paymentMethod: 'online' }).catch(() => null);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.paymentStatus === 'paid') return res.status(409).json({ message: 'This order is already paid.' });
    if (!['placed', 'confirmed'].includes(order.orderStatus)) return res.status(409).json({ message: 'This order cannot be paid.' });
    res.json({ order, razorpay: await razorpay.checkout(order, req.user) });
  } catch (e) { res.status(e.status || 503).json({ message: e.status ? e.message : 'Online payment could not start. Please retry.' }); }
});
// The Razorpay window's signed success result: verified here, then the order is marked paid automatically.
router.post('/:id/razorpay/verify', async (req, res) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id, paymentMethod: 'online' }).catch(() => null);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    const updated = await razorpay.verifyFromBrowser(order, req.body);
    res.json({ order: updated, message: updated?.paymentStatus === 'paid' ? 'Payment received. Thank you!' : 'Payment is being confirmed.' });
  } catch (e) { res.status(e.status || 503).json({ message: e.status ? e.message : 'Payment could not be confirmed yet. It will update automatically.' }); }
});
router.post('/:id/payment-reference', async (req,res)=>{
  try {
    const reference=String(req.body.reference || '').trim();
    if(!/^\d{12}$/.test(reference))return res.status(400).json({message:'Enter the 12-digit UPI transaction reference (UTR) from your payment app.'});
    const order=await Order.findOneAndUpdate({_id:req.params.id,user:req.user._id,paymentMethod:'upi',paymentStatus:{$in:['pending','failed']},orderStatus:{$in:['placed','confirmed']}},{$set:{paymentReference:reference,paymentSubmittedAt:new Date()}},{new:true});
    if(!order)return res.status(409).json({message:'This order is unavailable or cannot accept a payment reference.'});
    res.json({order,message:'Reference sent. The shop will verify receipt in its bank account.'});
  }catch {res.status(503).json({message:'Reference could not be saved. Please retry.'});}
});
router.get('/my', async (req, res) => res.json(await Order.find({ user: req.user._id }).sort({ createdAt: -1 })));
const getOwned = async (req) => {
  const o = await Order.findById(req.params.id).populate('user', 'name email emailVerified').catch(() => null);
  if (!o) return null;
  return req.user.role === 'admin' || String(o.user._id) === String(req.user._id) ? o : null;
};
router.get('/:id', async (req, res) => { const o = await getOwned(req); o ? res.json(o) : res.status(404).json({ message: 'Order not found' }); });
router.get('/:id/invoice-delivery', async (req, res) => {
  try {
    const order = await getOwned(req);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    const rows = await require('../models').InvoiceDelivery.find({ order: order._id }).select('channel status lastError acceptedAt');
    res.json({ emailConfigured: require('../services/mail').configured(), whatsappConfigured: require('../services/invoice-delivery').whatsappConfigured(), emailVerified: Boolean(order.user?.emailVerified), whatsappRequested: Boolean(order.invoiceWhatsApp), queued: Boolean(order.invoiceNoticePending), deliveries: rows });
  } catch { res.status(503).json({ message: 'Invoice delivery status could not be loaded.' }); }
});
router.put('/:id/cancel', async (req, res) => {
  try { res.json({ order: await cancelOrder(req.params.id, req.user) }); }
  catch(e) { res.status(e.status || 500).json({ message: e.status ? e.message : 'Cancellation could not finish. Retry to complete it safely.' }); }
});
router.get('/:id/invoice', async (req, res) => {
  try {
    const order=await getOwned(req);
    if(!order)return res.status(404).json({message:'Order not found'});
    const {createInvoice}=require('../services/invoice');
    const pdf=await createInvoice(order,{lang:req.query.lang==='gu'?'gu':'en'});
    res.set({'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="purchase-invoice-${order._id}.pdf"`,'Cache-Control':'private, no-store'});
    res.send(pdf);
  }catch(e){console.error('Invoice generation failed:',e.message);res.status(503).json({message:'Invoice could not be generated. Please retry.'});}
});
module.exports = router;

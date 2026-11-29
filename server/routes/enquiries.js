// Customer side of enquiry carts: send one, and see your own enquiries and their status.
const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { protect } = require('../middleware');
const { Enquiry } = require('../models');
const enquiries = require('../services/enquiries');
router.use(protect);
router.post('/', rateLimit({ windowMs: 60 * 1000, limit: 10 }), async (req, res) => {
  try { res.status(201).json(await enquiries.createEnquiry(req.user, req.body)); }
  catch (error) { res.status(error.status || 500).json({ message: error.status ? error.message : 'Your enquiry could not be sent. Please try again.', ...(error.stock ? { stock: error.stock } : {}) }); }
});
// Pay for an approved enquiry: it becomes a normal order at the shop's agreed prices (UPI QR or cash on delivery).
router.post('/:id/order', rateLimit({ windowMs: 60 * 1000, limit: 10 }), async (req, res) => {
  const { isValidObjectId, Types } = require('mongoose');
  if (!isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid enquiry.' });
  const reservationId = new Types.ObjectId();
  // Claim the enquiry first so a double tap can never create two orders.
  const enquiry = await Enquiry.findOneAndUpdate({ _id: req.params.id, user: req.user._id, status: 'approved', order: { $exists: false } }, { $set: { order: reservationId } }, { new: true });
  if (!enquiry) return res.status(409).json({ message: 'This enquiry is not ready for payment, or is already being paid. Refresh the page.' });
  req.body.items = enquiry.items.map(item => ({ productId: String(item.product), qty: item.qty }));
  await require('./orders').placeOrder(req, res, {
    reservationId, shippingFee: enquiry.deliveryFee || 0,
    prices: new Map(enquiry.items.map(item => [String(item.product), item.price])),
    onCreated: order => Enquiry.updateOne({ _id: enquiry._id, order: reservationId }, { $set: { status: 'ordered', order: order._id } }),
  });
  // Order not created (stock gone, bad address…): release the claim so the customer can try again.
  if (res.statusCode >= 400) await Enquiry.updateOne({ _id: enquiry._id, order: reservationId, status: 'approved' }, { $unset: { order: 1 } }).catch(() => {});
});
router.get('/mine', async (req, res) => {
  const list = await Enquiry.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50).lean();
  res.set('Cache-Control', 'private, no-store').json(list.map(enquiries.view));
});
module.exports = router;

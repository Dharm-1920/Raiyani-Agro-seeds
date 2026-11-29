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
router.get('/mine', async (req, res) => {
  const list = await Enquiry.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50).lean();
  res.set('Cache-Control', 'private, no-store').json(list.map(enquiries.view));
});
module.exports = router;

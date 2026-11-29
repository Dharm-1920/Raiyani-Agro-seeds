// Mounted before express.json(): the Razorpay webhook signature is checked against the raw body.
const express = require('express');
const router = express.Router();
const { paymentConfig } = require('../services/payments');
const razorpay = require('../services/razorpay');
router.get('/options', (req, res) => { const config = paymentConfig(); res.json({ cod: true, upi: config.enabled, upiReason: config.reason, online: razorpay.configured() }); });
// Razorpay → website: confirms payments even if the customer closed the browser.
// Set this URL in Razorpay Dashboard → Webhooks: https://<site>/api/payments/razorpay/webhook (events: payment.captured, order.paid)
router.post('/razorpay/webhook', express.raw({ type: 'application/json', limit: '256kb' }), async (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
  if (!razorpay.validWebhook(raw, req.get('X-Razorpay-Signature'))) return res.status(400).json({ message: 'Invalid signature' });
  try { await razorpay.handleWebhook(JSON.parse(raw)); res.json({ ok: true }); }
  catch (error) { console.error('Razorpay webhook failed:', error.message); res.status(error.status === 409 ? 200 : 500).json({ ok: false }); }
});
module.exports = { router };

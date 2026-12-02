require('dotenv').config();
// The shop's receiving UPI ID is public (it is printed on every payment QR), so the live site
// falls back to it when the host has no SHOP_UPI_ID set. A host environment value still wins.
if (process.env.NODE_ENV === 'production' && !String(process.env.SHOP_UPI_ID || '').trim()) process.env.SHOP_UPI_ID = 'djraiyani5609@okhdfcbank';
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const { Message, Enquiry, User, AuthToken, InvoiceDelivery, CounterBill, CounterCustomer, Expense, JournalEntry, PaymentReminder, RestockDelivery, WhatsAppPreference, StockSubscription, DeviceToken } = require('./models');
if (!process.env.JWT_SECRET) { console.error('JWT_SECRET missing in .env'); process.exit(1); }
const app = express();
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
// Allow exactly the small inline scripts in index.html (e.g. the no-flash theme script) by their SHA-256 hash.
const inlineScriptHashes = (() => {
  try {
    const html = require('fs').readFileSync(require('path').join(__dirname, '../client/dist/index.html'), 'utf8');
    return [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/g)]
      .map(match => `'sha256-${require('crypto').createHash('sha256').update(match[1]).digest('base64')}'`);
  } catch { return []; }
})();
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: { directives: { imgSrc: ["'self'", 'data:', 'https:'], frameSrc: ["'self'", 'https://www.google.com', 'https://maps.google.com', 'https://api.razorpay.com', 'https://checkout.razorpay.com'], scriptSrc: ["'self'", 'https://checkout.razorpay.com', ...inlineScriptHashes], connectSrc: ["'self'", 'https://api.razorpay.com', 'https://lumberjack.razorpay.com'] } } }));
app.use(cors({ origin: process.env.CLIENT_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173', credentials: true }));
// gzip text responses (JS, CSS, HTML, JSON). Farmers on slow 3G download about 4x fewer bytes.
app.use(require('compression')());
// Tiny wake-up check for keep-alive pings (UptimeRobot) and the "server is waking up" banner. Never touches the database.
app.get('/health', (req, res) => { res.set('Cache-Control', 'no-store'); res.json({ ok: true, db: mongoose.connection.readyState === 1, uptime: Math.round(process.uptime()) }); });
const payments = require('./routes/payments');
app.use('/api/payments', payments.router);
// Meta signatures must be checked against the unmodified raw body.
app.use('/api/whatsapp/webhook', require('./routes/whatsapp-meta'));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
// strip Mongo operators from input
const clean = (o) => { if (o && typeof o === 'object') for (const k of Object.keys(o)) { if (k.startsWith('$') || k.includes('.')) delete o[k]; else clean(o[k]); } };
app.use((req, res, next) => { clean(req.body); clean(req.query); next(); });
if (process.env.UPLOAD_STORAGE === 'mongodb') app.use('/uploads', require('./routes/images'));
app.use('/uploads', express.static(require('./upload-directory')));
app.use('/uploads', (req, res) => res.sendStatus(404));
app.get('/api/health', (req, res) => res.status(mongoose.connection.readyState === 1 ? 200 : 503).json({ ok: mongoose.connection.readyState === 1 }));
// The limit slows down password guessing. The read-only "who am I" check runs on every page load (and many
// farmers share one mobile-network IP), so it is not counted; otherwise signed-in customers appeared signed out.
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 50, skip: req => req.method === 'GET' && req.path === '/me' }), require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/blog', require('./routes/blog').publicRouter);
app.use('/api/admin/blog', require('./routes/blog').adminRouter);
app.use('/api/account', require('./routes/account'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/enquiries', require('./routes/enquiries'));
app.use('/api/invoices', rateLimit({ windowMs: 60000, limit: 30 }), require('./routes/invoice-links'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/admin/counter-bills', require('./routes/counter-bills'));
app.use('/api/admin/bookkeeping', require('./routes/bookkeeping'));
app.use('/api/admin/counter-customers', require('./routes/counter-customers'));
app.use('/api/admin/account-book', require('./routes/account-book'));
app.use('/api/admin/daily-register', require('./routes/daily-register'));
app.post('/api/contact', require('./middleware').protect, rateLimit({ windowMs: 60 * 60 * 1000, limit: 10 }), async (req, res) => {
  // Farmers often have a phone number but no email, so either one is accepted.
  const { normalizePhone, normalizeEmail } = require('./services/identity');
  const text = value => typeof value === 'string' ? value.trim() : '';
  const name = text(req.body.name).slice(0, 120), message = text(req.body.message).slice(0, 4000);
  const contact = text(req.body.contact || req.body.email || req.body.phone);
  const email = contact.includes('@') ? normalizeEmail(contact) : '';
  const phone = email ? null : normalizePhone(contact);
  if (!name || !message || !contact) return res.status(400).json({ message: 'All fields required' });
  if (contact.includes('@') ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) : !phone) return res.status(400).json({ message: 'Enter a valid phone number or email address.' });
  await Message.create({ user: req.user._id, name, message, ...(email ? { email } : { phone }) }); res.status(201).json({ ok: true });
});
app.use('/api', (req, res) => res.status(404).json({ message: 'Not found' }));
// Sitemap with one entry per published blog post (falls back to the static list if the database is unavailable).
app.get('/sitemap.xml', require('./routes/blog').sitemap);
if (process.env.SERVE_CLIENT === 'true') app.use(require('./frontend')(undefined, { meta: require('./routes/blog').pageMeta }));
app.use((req, res) => res.status(404).json({ message: 'Not found' }));
app.use((err, req, res, next) => { console.error(err); res.status(err.status || 500).json({ message: err.message || 'Server error' }); });
process.on('unhandledRejection', (e) => console.error(e));
// Start answering straight away (shop pages, /health) while the database connects. On a Render cold start this
// lets the page and the "waking up" message appear sooner; API calls simply wait for the connection.
app.listen(process.env.PORT || 5000, () => console.log('API on port ' + (process.env.PORT || 5000)));
mongoose.connect(process.env.MONGO_URI).then(async () => {
  await Promise.all([User.init(), AuthToken.init(), InvoiceDelivery.init(), CounterBill.init(), CounterCustomer.init(), Expense.init(), JournalEntry.init(), PaymentReminder.init(), RestockDelivery.init(), WhatsAppPreference.init(), StockSubscription.init(), DeviceToken.init()]);
  require('./services/notifications').startNotificationWorker();
  require('./services/invoice-delivery').startWorker();
  require('./services/payment-reminders').startWorker();
  require('./services/restock-whatsapp').startWorker();
  require('./services/translation-backfill').startWorker();
  await require('./services/customer-ids').assignMissingCustomerIds().catch(e => console.error('Customer IDs will be assigned on the next start.', e.message));
  await Enquiry.init();
  // One-time: add the shop's prepared product list (server/data/catalogue.json). Never blocks start-up.
  require('./services/catalogue-import').importOnce()
    .then(added => { if (added) console.log(`Product list added: ${added.length} products.`); })
    .catch(e => console.error('Product list import will retry on the next start:', e.message));
  // Starter farmer blog posts are added once, as drafts, for the shop to review before publishing.
  require('./services/blog-seed').seedOnce()
    .then(added => { if (added) console.log(`Blog drafts added: ${added}.`); })
    .catch(e => console.error('Blog drafts will be added on the next start:', e.message));
}).catch((e) => { console.error('Mongo connection failed', e.message); process.exit(1); });

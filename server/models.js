const mongoose = require('mongoose');
const { Schema } = mongoose;
const deliveryAddressSchema = new Schema({
  label: String, name: String, phone: String, line1: String, line2: String,
  landmark: String, city: String, state: String, postalCode: String,
});
// Running numbers (customer IDs, enquiry numbers). $inc is atomic, so two sign-ups never share a number.
const Counter = mongoose.model('Counter', new Schema({ _id: String, seq: { type: Number, default: 0 } }));
const nextNumber = async name => (await Counter.findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { new: true, upsert: true })).seq;
const CUSTOMER_ID_START = 1000; // first customer is RAS-1001
const nextCustomerId = async () => CUSTOMER_ID_START + await nextNumber('customer');
const userSchema = new Schema({
  // Short number shown as "RAS-1001" so the shop can find a customer quickly.
  customerId: { type: Number, unique: true, sparse: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: String, address: String,
  deliveryAddresses: { type: [deliveryAddressSchema], default: undefined },
  defaultDeliveryAddressId: String, addressBookVersion: { type: Number, default: 0 },
  phoneLogin: { type: String, unique: true, sparse: true },
  googleId: { type: String, unique: true, sparse: true },
  emailVerified: { type: Boolean, default: false },
  passwordEnabled: { type: Boolean, default: true },
  authVersion: { type: Number, default: 0 },
  cart: [{ product: { type: Schema.Types.ObjectId, ref: 'Product' }, qty: { type: Number, min: 1, max: 10000 } }],
  password: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
}, { timestamps: true });
userSchema.pre('save', async function assignCustomerId() { if (this.isNew && !this.customerId) this.customerId = await nextCustomerId(); });
const User = mongoose.model('User', userSchema);
const Product = mongoose.model('Product', new Schema({
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  nameGu: { type: String, default: '' },
  descriptionGu: { type: String, default: '' },
  categoryGu: { type: String, default: '' },
  unitGu: { type: String, default: '' },
  category: { type: String, required: true },
  // The online shop is enquiry-only, so products can be saved without a price (0 = ask for price).
  price: { type: Number, default: 0, min: 0 },
  mrp: { type: Number, min: 0 },
  unit: { type: String, default: 'pack' },
  // Optional shop details. Older products without them keep working: no price is shown ("Price on request").
  packSize: { type: String, default: '', trim: true, maxlength: 40 }, // e.g. "5 kg", "250 ml"
  priceVisible: { type: Boolean, default: false }, // show the price online only when the shop says so
  brand: { type: String, default: '', trim: true, maxlength: 80 }, // company, e.g. "Syngenta"
  crops: { type: [String], default: undefined }, // crop keys from services/catalog-meta.js, e.g. ["jeera"]
  stock: { type: Number, default: 0, min: 0 },
  images: [String],
  isActive: { type: Boolean, default: true },
  isDeleted: { type: Boolean, default: false },
  cancellationRestocks: { type: [Schema.Types.ObjectId], default: [], select: false },
}, { timestamps: true }));
const Order = mongoose.model('Order', new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  items: [{ product: { type: Schema.Types.ObjectId, ref: 'Product' }, name: String, nameGu: String, price: Number, qty: Number }],
  shipping: { name: String, phone: String, address: String },
  itemsTotal: Number, shippingFee: Number, totalAmount: Number,
  // online = Razorpay (UPI, cards, net banking), confirmed automatically; upi = shop's UPI QR, checked by hand.
  paymentMethod: { type: String, enum: ['upi', 'cod', 'online'], required: true },
  gateway: String, gatewayOrderId: { type: String, index: true, sparse: true },
  paymentStatus: { type: String, enum: ['pending', 'paid', 'failed', 'refunded'], default: 'pending' },
  orderStatus: { type: String, enum: ['placed', 'confirmed', 'shipped', 'delivered', 'cancelled'], default: 'placed' },
  transactionId: String, paymentReference: String, paymentSubmittedAt: Date,
  paymentVerifiedBy: { type: Schema.Types.ObjectId, ref: 'User' }, paymentVerifiedAt: Date,
  refundReference: String, refundVerifiedBy: { type: Schema.Types.ObjectId, ref: 'User' }, refundVerifiedAt: Date,
  cancelledAt: Date, cancelledBy: { type: String, enum: ['customer', 'admin'] },
  deliveredAt: Date, // cash-on-delivery sales are booked on this date
  stockRestored: { type: Boolean, default: false },
  adminNoticePending: { type: Boolean, default: false },
  deliveryNoticePending: { type: Boolean, default: false },
  invoiceNoticePending: { type: Boolean, default: false },
  invoiceEmail: String,
  invoiceLanguage: { type: String, enum: ['en', 'gu'], default: 'en' },
  invoiceWhatsApp: { type: Boolean, default: false },
  invoicePhone: String,
  refundStatus: { type: String, enum: ['none', 'pending_review', 'completed'], default: 'none' },
}, { timestamps: true }));
// A customer's enquiry cart, sent from the website. The shop approves or rejects it; prices are agreed on WhatsApp/phone.
const Enquiry = mongoose.model('Enquiry', new Schema({
  number: { type: Number, required: true, unique: true }, // shown as "ENQ-12"
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  customerId: { type: Number, index: true },
  name: String, phone: String, email: String, place: String,
  // price = the unit price the shop agreed when approving.
  items: [{ product: { type: Schema.Types.ObjectId, ref: 'Product' }, name: String, nameGu: String, category: String, image: String, qty: { type: Number, min: 1, max: 10000 }, price: { type: Number, min: 0 } }],
  // ordered = the customer accepted the quote and it became the linked order (paid by UPI or cash on delivery).
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'ordered'], default: 'pending', index: true },
  deliveryFee: { type: Number, min: 0, default: 0 }, total: Number,
  order: { type: Schema.Types.ObjectId, ref: 'Order' },
  note: String, decidedAt: Date, decidedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true }));
// Walk-in bills are separate from website orders and never create a customer login.
const counterCustomerSchema = new Schema({
  name: { type: String, required: true, trim: true },
  phone: { type: String, unique: true, sparse: true }, address: { type: String, default: '' },
  preferredLanguage: { type: String, enum: ['en', 'gu'], default: 'en' },
  requestKey: { type: String, required: true, unique: true }, requestHash: { type: String, required: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
const CounterCustomer = mongoose.model('CounterCustomer', counterCustomerSchema);
const CounterBill = mongoose.model('CounterBill', new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  requestKey: { type: String, required: true, unique: true },
  requestHash: { type: String, required: true },
  source: { type: String, default: 'counter', enum: ['counter'] },
  counterCustomer: { type: Schema.Types.ObjectId, ref: 'CounterCustomer', index: true },
  shipping: { name: String, phone: String, address: String },
  items: [{ product: { type: Schema.Types.ObjectId, ref: 'Product' }, name: String, nameGu: String, unit: String, price: Number, qty: Number }],
  itemsTotal: Number, shippingFee: { type: Number, default: 0 }, discount: Number, totalAmount: Number,
  paymentMethod: { type: String, enum: ['cash', 'upi', 'card', 'later'], required: true },
  paymentStatus: { type: String, enum: ['pending', 'partial', 'paid'], required: true },
  paidCents: { type: Number, min: 0 },
  payments: [{ requestKey: String, amountCents: Number, method: { type: String, enum: ['cash', 'upi', 'card'] }, receivedAt: Date, enteredBy: { type: Schema.Types.ObjectId, ref: 'User' }, note: String }],
  remindersEnabled: { type: Boolean, default: false },
  nextReminderAt: Date,
  orderStatus: { type: String, default: 'delivered' },
  invoiceLanguage: { type: String, enum: ['en', 'gu'], default: 'en' },
  invoicePhone: String, invoiceWhatsApp: { type: Boolean, default: false },
  invoiceNoticePending: { type: Boolean, default: false },
}, { timestamps: true }));
const expenseSchema = new Schema({
  requestKey: { type: String, required: true, unique: true }, requestHash: String,
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  description: { type: String, required: true }, category: String, payee: String,
  amountCents: { type: Number, required: true, min: 1 },
  method: { type: String, enum: ['cash', 'upi'], required: true }, occurredAt: { type: Date, required: true },
}, { timestamps: true });
// Cancelled entries stay in the books as an audit trail and are left out of every total.
const voidFields = { voidedAt: Date, voidReason: String, voidedBy: { type: Schema.Types.ObjectId, ref: 'User' } };
expenseSchema.add(voidFields);
const Expense = mongoose.model('Expense', expenseSchema);
// Stock bought from a supplier. Amounts are paise (integers) like the other books.
const Purchase = mongoose.model('Purchase', new Schema({
  requestKey: { type: String, required: true, unique: true }, requestHash: { type: String, required: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  supplier: { name: { type: String, required: true }, phone: String, gstin: String },
  supplierKey: { type: String, required: true, index: true },
  billNumber: String, occurredAt: { type: Date, required: true, index: true },
  items: [{ product: { type: Schema.Types.ObjectId, ref: 'Product' }, name: String, unit: String, qty: Number, rateCents: Number, gstPercent: Number, amountCents: Number, taxCents: Number }],
  subtotalCents: Number, taxCents: Number, otherChargesCents: Number, totalCents: { type: Number, required: true, min: 1 },
  paidCents: { type: Number, default: 0, min: 0 }, paymentMethod: { type: String, enum: ['cash', 'upi', 'credit'], required: true },
  addToStock: { type: Boolean, default: false }, stockApplied: { type: Boolean, default: false }, stockReversed: { type: Boolean, default: false },
  note: String, ...voidFields,
}, { timestamps: true }));
const SupplierPayment = mongoose.model('SupplierPayment', new Schema({
  requestKey: { type: String, required: true, unique: true }, requestHash: { type: String, required: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  supplier: { name: { type: String, required: true }, phone: String }, supplierKey: { type: String, required: true, index: true },
  amountCents: { type: Number, required: true, min: 1 }, method: { type: String, enum: ['cash', 'upi'], required: true },
  occurredAt: { type: Date, required: true, index: true }, note: String, ...voidFields,
}, { timestamps: true }));
// End-of-day cash count. One per India calendar day; closing again updates it.
const DayClose = mongoose.model('DayClose', new Schema({
  date: { type: String, required: true, unique: true }, countedCashCents: { type: Number, required: true, min: 0 },
  expectedCashCents: { type: Number, required: true }, note: String,
  closedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true }, closedByName: String,
}, { timestamps: true }));
const JournalEntry = mongoose.model('JournalEntry', new Schema({
  requestKey: { type: String, required: true, unique: true }, requestHash: { type: String, required: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  occurredAt: { type: Date, required: true }, description: { type: String, required: true },
  debitAccount: { type: String, required: true }, creditAccount: { type: String, required: true },
  amountCents: { type: Number, required: true, min: 1 },
}, { timestamps: true }));
const reminderSchema = new Schema({
  bill: { type: Schema.Types.ObjectId, ref: 'CounterBill', required: true },
  scheduledFor: { type: Date, required: true },
  status: { type: String, enum: ['pending', 'sending', 'accepted', 'cancelled', 'failed'], default: 'pending' },
  attempts: { type: Number, default: 0 }, nextAttemptAt: { type: Date, default: Date.now },
  leaseUntil: Date, acceptedAt: Date, providerId: String, lastError: String, amountCents: Number,
}, { timestamps: true });
reminderSchema.index({ bill: 1, scheduledFor: 1 }, { unique: true });
reminderSchema.index({ status: 1, nextAttemptAt: 1 });
const PaymentReminder = mongoose.model('PaymentReminder', reminderSchema);
const Message = mongoose.model('Message', new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User' },
  name: String, email: String, phone: String, message: String, isRead: { type: Boolean, default: false },
}, { timestamps: true }));
const notificationSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  eventKey: { type: String, required: true },
  type: { type: String, enum: ['restock', 'delivery', 'purchase', 'enquiry'], required: true },
  title: String, titleGu: String, message: String, messageGu: String, link: String,
  isRead: { type: Boolean, default: false },
}, { timestamps: true });
notificationSchema.index({ user: 1, eventKey: 1 }, { unique: true });
notificationSchema.index({ user: 1, createdAt: -1 });
const Notification = mongoose.model('Notification', notificationSchema);
// One row per Android app installation that can receive instant (Firebase) notifications.
const deviceTokenSchema = new Schema({
  token: { type: String, required: true, unique: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  platform: { type: String, enum: ['android'], default: 'android' },
}, { timestamps: true });
const DeviceToken = mongoose.model('DeviceToken', deviceTokenSchema);
const subscriptionSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
  active: { type: Boolean, default: true }, notifiedAt: Date,
  whatsapp: { type: Boolean, default: false }, whatsappPhone: String, whatsappConsentAt: Date,
  language: { type: String, enum: ['en', 'gu'], default: 'en' }, cancelledAt: Date,
}, { timestamps: true });
subscriptionSchema.index({ user: 1, product: 1 }, { unique: true, partialFilterExpression: { active: true } });
const StockSubscription = mongoose.model('StockSubscription', subscriptionSchema);
const ProductImage = mongoose.model('ProductImage', new Schema({
  filename: { type: String, required: true, unique: true },
  contentType: { type: String, enum: ['image/jpeg', 'image/png', 'image/webp'], required: true },
  data: { type: Buffer, required: true },
}, { timestamps: true }));
const authTokenSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  purpose: { type: String, enum: ['reset', 'verify', 'app-login'], required: true },
  challenge: String, // app-login only: SHA-256 of the secret the Android app keeps
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });
authTokenSchema.index({ user: 1, purpose: 1 }, { unique: true });
authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
const AuthToken = mongoose.model('AuthToken', authTokenSchema);
const invoiceDeliverySchema = new Schema({
  source: { type: String, enum: ['order', 'counter'], default: 'order' },
  order: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  channel: { type: String, enum: ['email', 'whatsapp'], required: true },
  recipient: { type: String, required: true },
  language: { type: String, enum: ['en', 'gu'], default: 'en' },
  status: { type: String, enum: ['pending', 'sending', 'accepted', 'failed'], default: 'pending' },
  attempts: { type: Number, default: 0 },
  nextAttemptAt: { type: Date, default: Date.now },
  leaseUntil: Date, acceptedAt: Date, providerId: String,
  // Safe diagnostic codes only: never store SMTP credentials, tokens, or provider response bodies.
  lastError: String,
}, { timestamps: true });
invoiceDeliverySchema.index({ order: 1, channel: 1 }, { unique: true });
invoiceDeliverySchema.index({ status: 1, nextAttemptAt: 1 });
const InvoiceDelivery = mongoose.model('InvoiceDelivery', invoiceDeliverySchema);
const WhatsAppPreference = mongoose.model('WhatsAppPreference', new Schema({
  phone: { type: String, required: true, unique: true }, optedOut: { type: Boolean, default: false }, optedOutAt: Date,
}, { timestamps: true }));
const restockDeliverySchema = new Schema({
  subscription: { type: Schema.Types.ObjectId, ref: 'StockSubscription', required: true, unique: true },
  product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true }, recipient: { type: String, required: true },
  language: { type: String, enum: ['en', 'gu'], default: 'en' },
  status: { type: String, enum: ['pending', 'sending', 'accepted', 'failed', 'cancelled'], default: 'pending' },
  attempts: { type: Number, default: 0 }, nextAttemptAt: Date, leaseUntil: Date,
  providerId: String, acceptedAt: Date, lastError: String,
  deliveryStatus: String, deliveryTimestamp: Number,
}, { timestamps: true });
restockDeliverySchema.index({ status: 1, nextAttemptAt: 1 });
const RestockDelivery = mongoose.model('RestockDelivery', restockDeliverySchema);
[InvoiceDelivery, PaymentReminder, RestockDelivery].forEach(model => model.schema.add({ deliveryStatus: String, deliveryTimestamp: Number, deliveryRank: Number }));
// Farmer blog: every post has English and Gujarati text. Only "published" posts are visible to customers.
const blogPostSchema = new Schema({
  slug: { type: String, required: true, unique: true, trim: true, lowercase: true, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/, maxlength: 120 },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  titleGu: { type: String, default: '', trim: true, maxlength: 160 },
  excerpt: { type: String, default: '', trim: true, maxlength: 300 }, // also the meta description
  excerptGu: { type: String, default: '', trim: true, maxlength: 300 },
  content: { type: String, default: '' }, // sanitised HTML from the admin editor
  contentGu: { type: String, default: '' },
  coverImage: { type: String, default: '' },
  category: { type: String, enum: ['seeds', 'fertilizer', 'pest-control', 'crop-guide', 'seasonal-tips'], default: 'crop-guide' },
  crops: { type: [String], default: [] },
  status: { type: String, enum: ['draft', 'published'], default: 'draft', index: true },
  publishedAt: Date,
  author: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
blogPostSchema.index({ status: 1, publishedAt: -1 });
const BlogPost = mongoose.model('BlogPost', blogPostSchema);
module.exports = { BlogPost, Counter, nextNumber, nextCustomerId, Enquiry, User, Product, Order, CounterBill, CounterCustomer, Expense, Purchase, SupplierPayment, DayClose, JournalEntry, PaymentReminder, Message, Notification, DeviceToken, StockSubscription, ProductImage, AuthToken, InvoiceDelivery, WhatsAppPreference, RestockDelivery };

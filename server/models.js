import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name, required: true });
// All money is stored as integer paise, never floats.
const money = { type: Number, required: true, min: 0, validate: Number.isInteger };

export const User = model('User', new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  favourites: [{ type: Schema.Types.ObjectId, ref: 'Product' }], // oldest first
  cart: [{ _id: false, product: ref('Product'), size: { type: String, required: true }, qty: { type: Number, required: true, min: 1 } }],
}, { timestamps: true }));

const productSchema = new Schema({
  code: { type: String, immutable: true }, // set by the server, see product-code.js
  name: { type: String, required: true },
  description: { type: String, required: true },
  category: { type: String, enum: ['Tops', 'Bottoms'], required: true, index: true },
  image: { type: String, required: true }, // the main picture
  moreImages: [String], // further pictures for the product page, in order
  price: money, // what customers pay
  mrp: { type: Number, min: 0, default: null, validate: (v) => v === null || Number.isInteger(v) }, // original price, display only
  sizes: [{ _id: false, size: { type: String, required: true }, stock: { type: Number, required: true, min: 0 } }],
  lowStockAt: { type: Number, default: 5, min: 0 },
  active: { type: Boolean, default: true },
}, { timestamps: true });
// Partial, so products from before codes existed do not clash while they have none.
productSchema.index({ code: 1 }, { unique: true, partialFilterExpression: { code: { $type: 'string' } } });
export const Product = model('Product', productSchema);

export const Counter = model('Counter', new Schema({ _id: String, seq: { type: Number, default: 0 } }));

const reviewSchema = new Schema({
  product: ref('Product'),
  user: ref('User'),
  name: { type: String, required: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, required: true, maxlength: 1000 },
  sample: { type: Boolean, default: false }, // demo data, labelled as such in the shop
}, { timestamps: true });
reviewSchema.index({ product: 1, user: 1 }, { unique: true });
export const Review = model('Review', reviewSchema);

// Store-wide settings edited by the admin, one document per topic.
export const Setting = model('Setting', new Schema({ _id: String, value: Schema.Types.Mixed }));

export const Coupon = model('Coupon', new Schema({
  code: { type: String, required: true, unique: true, uppercase: true },
  type: { type: String, enum: ['percent', 'flat'], required: true },
  value: { type: Number, required: true, min: 1 }, // percent, or paise when flat
  minSubtotal: { type: Number, default: 0 },
  maxDiscount: { type: Number, default: 0 },       // 0 = no cap
  usageLimit: { type: Number, default: 0 },        // 0 = unlimited
  used: { type: Number, default: 0 },
  expiresAt: Date,
  active: { type: Boolean, default: true },
}, { timestamps: true }));

const orderSchema = new Schema({
  orderNo: { type: String, required: true, unique: true },
  sample: { type: Boolean, default: false }, // demo data that never reserved stock
  user: ref('User'),
  idempotencyKey: { type: String, required: true },
  items: [{ _id: false, product: ref('Product'), name: String, size: String, image: String, price: money, qty: Number, lineTotal: money }],
  subtotal: money, discount: money, shipping: money, total: money,
  couponCode: String,
  customer: { name: String, email: String, phone: String, address: String, city: String, state: String, pincode: String },
  paymentMethod: { type: String, enum: ['cod', 'online'], required: true },
  paymentStatus: { type: String, enum: ['pending', 'paid', 'refund_due', 'refunded'], default: 'pending' },
  gatewayOrderId: String,
  gatewayPaymentId: String,
  status: { type: String, enum: ['placed', 'confirmed', 'shipped', 'delivered', 'cancelled'], default: 'placed' },
  timeline: [{ _id: false, status: String, note: String, at: { type: Date, default: Date.now } }],
}, { timestamps: true });
orderSchema.index({ user: 1, idempotencyKey: 1 }, { unique: true });
export const Order = model('Order', orderSchema);

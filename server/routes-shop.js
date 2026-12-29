import { Router } from 'express';
import { invoicePdf } from './invoice-pdf.js';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { inTransaction } from './db.js';
import { limitRequests } from './rate-limit.js';
import { invoiceDetails } from './invoices.js';
import { pageNumber, pageInfo, slicePage } from './page.js';
import { expireUnpaid } from './unpaid.js';
import { emailEnabled } from './email.js';
import { emailOrder } from './order-emails.js';
import { sendReset, resetPassword } from './password-reset.js';
import { stateName } from '../src/states.js';
import { z } from 'zod';
import { User, Product, Order } from './models.js';
import { withCodes, codeQuery } from './product-code.js';
import { recordPayment } from './record-payment.js';
import { parse, fail, objectId, checkId, escapeRegex } from './http.js';
import { startSession, endSession, requireUser, publicUser } from './auth.js';
import { priceCart, FREE_SHIPPING_FROM } from './pricing.js';
import { removeOrdered } from './routes-cart.js';
import { reserve, cancelOrder } from './inventory.js';
import { returnsPolicies } from './support/policies.js';
import { correct, hasWords } from './spelling.js';
import { legalPage } from './legal.js';
import { getStorefront } from './storefront.js';
import { supportEnabled } from './support/groq.js';
import { paymentsEnabled, createGatewayOrder, validSignature } from './payments.js';

export const shop = Router();

/* ---------- auth ---------- */
const attempts = 'Too many attempts. Try again in a few minutes.';
const limiter = limitRequests('sign-in', { minutes: 15, limit: 30, message: attempts });
const resetLimiter = limitRequests('reset', { minutes: 15, limit: 10, message: attempts });
const email = z.string().trim().toLowerCase().email('Enter a valid email');
const newPassword = z.string().min(8, 'Use at least 8 characters').max(72);

shop.post('/auth/register', limiter, async (req, res) => {
  const body = parse(z.object({
    name: z.string().trim().min(2, 'Enter your name').max(60),
    email,
    password: newPassword,
  }), req.body);
  if (await User.exists({ email: body.email })) fail(409, 'An account with this email already exists');
  const user = await User.create({ name: body.name, email: body.email, passwordHash: await bcrypt.hash(body.password, 10) });
  startSession(res, user);
  res.status(201).json({ user: publicUser(user) });
});

shop.post('/auth/login', limiter, async (req, res) => {
  const body = parse(z.object({ email, password: z.string().min(1, 'Enter your password').max(72) }), req.body);
  const user = await User.findOne({ email: body.email });
  if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) fail(401, 'Wrong email or password');
  startSession(res, user);
  res.json({ user: publicUser(user) });
});

// The answer is the same whether or not the account exists.
shop.post('/auth/forgot', resetLimiter, async (req, res) => {
  if (!emailEnabled()) fail(503, 'Password reset by email is not set up.');
  await sendReset(parse(z.object({ email }), req.body).email);
  res.json({ ok: true });
});
shop.post('/auth/reset', resetLimiter, async (req, res) => {
  const body = parse(z.object({ token: z.string().min(20).max(100), password: newPassword }), req.body);
  const user = await resetPassword(body.token, body.password);
  startSession(res, user);
  res.json({ user: publicUser(user) });
});

shop.post('/auth/logout', (_req, res) => { endSession(res); res.json({ ok: true }); });
shop.get('/auth/me', (req, res) => res.json({ user: publicUser(req.user) || null }));
const ON_SALE = { $expr: { $gt: ['$mrp', '$price'] } };
shop.get('/config', async (_req, res) => res.json({
  payments: paymentsEnabled(), razorpayKeyId: paymentsEnabled() ? process.env.RAZORPAY_KEY_ID : null,
  passwordReset: emailEnabled(), freeShippingFrom: FREE_SHIPPING_FROM, support: supportEnabled(), supportEmail: process.env.SUPPORT_EMAIL || null, ...await getStorefront(),
  hasSale: Boolean(await Product.exists({ active: true, ...ON_SALE })),
}));

shop.get('/policies', (_req, res) => res.json({
  policies: returnsPolicies.map(({ title, text }) => ({ title, text })), email: process.env.SUPPORT_EMAIL || null,
}));

shop.get('/legal/:page', (req, res) => res.json(legalPage(req.params.page) || fail(404, 'Page not found')));

/* ---------- catalogue ---------- */
const publicProduct = (p) => ({ id: p.id, code: p.code || null, name: p.name, description: p.description, category: p.category,
  image: p.image, price: p.price, mrp: p.mrp > p.price ? p.mrp : null, inStock: p.sizes.some((v) => v.stock > 0),
  sizes: p.sizes.map((v) => ({ size: v.size, inStock: v.stock > 0, lowStock: v.stock > 0 && v.stock <= p.lowStockAt ? v.stock : null })) });

const PER_PAGE = 24, SEARCHED = 500;
shop.get('/products', async (req, res) => {
  const q = parse(z.object({
    q: z.string().trim().max(60).optional(),
    category: z.string().max(40).optional(),
    sale: z.literal('1').optional(),
    size: z.string().max(60).optional(), // one or more, separated by commas
    min: z.string().regex(/^\d{1,6}$/).transform(Number).optional(), // rupees
    max: z.string().regex(/^\d{1,6}$/).transform(Number).optional(),
    sort: z.enum(['new', 'price_asc', 'price_desc']).optional(),
    page: pageNumber,
    ids: z.string().regex(/^[a-f0-9]{24}(,[a-f0-9]{24}){0,199}$/i, 'Invalid IDs').optional(), // exactly these, for the cart and favourites
  }), req.query);
  if (q.ids) return res.json({ products: (await Product.find({ _id: { $in: q.ids.split(',') }, active: true })).map(publicProduct) });
  const filter = { active: true };
  if (q.category) filter.category = q.category;
  if (q.sale) Object.assign(filter, ON_SALE);
  if (q.size) filter.sizes = { $elemMatch: { size: { $in: q.size.split(',') }, stock: { $gt: 0 } } }; // sizes that can be bought now
  if (q.min !== undefined || q.max !== undefined)
    filter.price = { ...(q.min !== undefined && { $gte: q.min * 100 }), ...(q.max !== undefined && { $lte: q.max * 100 }) };
  if (q.q) {
    const code = codeQuery(q.q);
    filter.$or = [...['name', 'description', 'category'].map((f) => ({ [f]: new RegExp(escapeRegex(q.q), 'i') })), ...(code ? [code] : [])];
  }
  const sort = { new: { createdAt: -1, _id: -1 }, price_asc: { price: 1, _id: 1 }, price_desc: { price: -1, _id: 1 } }[q.sort || 'new'];
  // Searches are ordered by best match below, so they are read together and cut into pages afterwards.
  const found = Product.find(filter).sort(sort);
  let [items, total, categories, hasSale, [prices]] = await Promise.all([
    q.q ? found.limit(SEARCHED) : found.skip((q.page - 1) * PER_PAGE).limit(PER_PAGE),
    Product.countDocuments(filter),
    Product.distinct('category', { active: true }),
    Product.exists({ active: true, ...ON_SALE }),
    Product.aggregate([{ $match: { active: true } }, { $group: { _id: null, min: { $min: '$price' }, max: { $max: '$price' } } }]),
  ]);
  // The ends of the price slider: the whole shop's prices in rupees, rounded outwards to ₹50.
  const priceRange = prices ? { min: Math.floor(prices.min / 5000) * 50, max: Math.ceil(prices.max / 5000) * 50 } : null;
  let corrected = null; // what the results are for, when the spelling was fixed
  if (q.q && !items.length) {
    const words = correct(q.q, await Product.find({ active: true }).select('name description category').limit(500).lean());
    if (words) {
      const { $or, ...rest } = filter;
      items = (await Product.find(rest).sort(sort).limit(500)).filter((p) => hasWords(p, words));
      if (items.length) corrected = words.join(' ');
    }
  }
  if (q.q && !q.sort) { // best match: products with the words in their name come first
    const wanted = (corrected || q.q).toLowerCase();
    const inName = (p) => p.name.toLowerCase().includes(wanted);
    items.sort((a, b) => inName(b) - inName(a));
  }
  if (q.q) { total = items.length; items = slicePage(items, q.page, PER_PAGE); }
  res.json({ products: items.map(publicProduct), categories: categories.sort().reverse(), hasSale: Boolean(hasSale), priceRange, corrected, ...pageInfo(q.page, PER_PAGE, total) });
});

// "You may also like": products in stock, same category first, then the closest in price.
async function recommended(p) {
  const others = await Product.find({ _id: { $ne: p._id }, active: true, 'sizes.stock': { $gt: 0 } }).limit(500);
  const rank = (o) => [o.category === p.category ? 0 : 1, Math.abs(o.price - p.price)];
  return others.map((o) => [rank(o), o]).sort(([a], [b]) => a[0] - b[0] || a[1] - b[1]).slice(0, 4).map(([, o]) => publicProduct(o));
}

shop.get('/products/:id', async (req, res) => {
  const p = await Product.findOne({ _id: checkId(req.params.id), active: true });
  if (!p) fail(404, 'Product not found');
  res.json({ product: { ...publicProduct(p), images: [p.image, ...p.moreImages] }, recommended: await recommended(p) });
});

/* ---------- cart and checkout ---------- */
const items = z.array(z.object({
  productId: objectId,
  size: z.string().min(1, 'Choose a size').max(4),
  qty: z.number().int('Quantity must be a whole number').min(1).max(10),
})).min(1, 'Your cart is empty').max(30);
const couponCode = z.string().trim().max(30).optional();

shop.post('/cart/quote', async (req, res) => {
  const body = parse(z.object({ items, couponCode }), req.body);
  await expireUnpaid();
  const q = await priceCart(body.items, body.couponCode);
  res.json({ lines: q.lines, subtotal: q.subtotal, discount: q.discount, shipping: q.shipping, total: q.total,
    couponCode: q.coupon?.code || null, couponError: q.couponError?.message || null });
});

const checkout = z.object({
  items, couponCode,
  idempotencyKey: z.string().uuid(),
  paymentMethod: z.enum(['cod', 'online']),
  customer: z.object({
    name: z.string().trim().min(2, 'Enter the full name').max(60),
    email,
    phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number'),
    address: z.string().trim().min(8, 'Enter the full address').max(200),
    city: z.string().trim().min(2, 'Enter the city').max(50),
    state: z.string().max(60).transform((s, ctx) => stateName(s) || (ctx.addIssue({ code: 'custom', message: 'Choose the state' }), z.NEVER)),
    pincode: z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a 6-digit PIN code'),
  }),
});

shop.post('/orders', requireUser, async (req, res) => {
  const body = parse(checkout, req.body);
  const key = { user: req.user._id, idempotencyKey: body.idempotencyKey };
  const existing = await Order.findOne(key);
  if (existing) return res.json({ order: existing }); // double click / retry
  if (body.paymentMethod === 'online' && !paymentsEnabled()) fail(400, 'Online payment is not available');

  await expireUnpaid();
  const q = await priceCart(body.items, body.couponCode);
  if (q.couponError) throw q.couponError;
  const orderNo = `NS-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  // Asked for first: a transaction must not wait for another company's server.
  const gatewayOrderId = body.paymentMethod === 'online' ? await createGatewayOrder(q.total, orderNo) : undefined;

  let order;
  try {
    // Stock, the discount code, the order and the cart change together or not at all.
    order = await inTransaction(async (session) => {
      await reserve(q.lines, q.coupon, session);
      const [created] = await Order.create([{
        ...key, orderNo, items: q.lines, subtotal: q.subtotal, discount: q.discount, shipping: q.shipping,
        total: q.total, couponCode: q.coupon?.code, customer: body.customer, paymentMethod: body.paymentMethod, gatewayOrderId,
        timeline: [{ status: 'placed', note: body.paymentMethod === 'cod' ? 'Cash on delivery' : 'Awaiting payment' }],
      }], { session });
      await removeOrdered(req.user._id, q.lines, session);
      return created;
    });
  } catch (e) {
    if (e.code === 11000) {
      const winner = await Order.findOne(key);
      if (winner) return res.json({ order: winner });
    }
    throw e;
  }
  if (order.paymentMethod === 'cod') await emailOrder(order, 'placed'); // online orders get an email once they are paid
  res.status(201).json({ order });
});

const ownOrder = async (req) => {
  // Filtering by user means another customer's order is simply "not found".
  const o = await Order.findOne({ _id: checkId(req.params.id), user: req.user._id });
  return o || fail(404, 'Order not found');
};

const ORDERS_PER_PAGE = 10;
shop.get('/orders', requireUser, async (req, res) => {
  const { page } = parse(z.object({ page: pageNumber }), req.query);
  const mine = { user: req.user._id };
  const [orders, total] = await Promise.all([Order.find(mine).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * ORDERS_PER_PAGE).limit(ORDERS_PER_PAGE), Order.countDocuments(mine)]);
  res.json({ orders, ...pageInfo(page, ORDERS_PER_PAGE, total) });
});
shop.get('/orders/:id', requireUser, async (req, res) => {
  const [order] = await withCodes([await ownOrder(req)]);
  res.json({ order });
});
// Customers can open their own invoices; admins can open any.
const invoiceFor = (req) => invoiceDetails(checkId(req.params.id), req.user);
shop.get('/orders/:id/invoice', requireUser, async (req, res) => res.json(await invoiceFor(req)));
shop.get('/orders/:id/invoice.pdf', requireUser, async (req, res) => {
  const invoice = await invoiceFor(req);
  res.type('pdf').set('Cache-Control', 'private, no-store').attachment(`${invoice.number.replaceAll('/', '-')}.pdf`).send(await invoicePdf(invoice));
});
shop.post('/orders/:id/cancel', requireUser, async (req, res) =>
  res.json({ order: await cancelOrder(await ownOrder(req), 'Cancelled by customer', ['placed']) }));

shop.post('/orders/:id/verify-payment', requireUser, async (req, res) => {
  const body = parse(z.object({ paymentId: z.string().max(100), signature: z.string().max(200) }), req.body);
  const order = await ownOrder(req);
  // The gateway order ID comes from our database, not from the request.
  if (!order.gatewayOrderId || !validSignature(order.gatewayOrderId, body.paymentId, body.signature))
    fail(400, 'Payment could not be verified');
  res.json({ order: await recordPayment(order.gatewayOrderId, body.paymentId) });
});

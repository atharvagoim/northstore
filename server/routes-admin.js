import { Router } from 'express';
import { z } from 'zod';
import { Product, Order, Coupon, Review } from './models.js';
import { parse, fail, checkId, HttpError } from './http.js';
import { requireAdmin } from './auth.js';
import { cancelOrder } from './inventory.js';
import { SIZES } from './sizes.js';
import { DEFAULTS, storefrontBody, getStorefront, saveStorefront } from './storefront.js';
import { uploadAuth } from './images.js';
import { dashboard } from './dashboard.js';
import { nextProductCode, assignMissingCodes, withCodes } from './product-code.js';
import { orderSearch } from './order-search.js';

export const admin = Router();
admin.use(requireAdmin); // every route below is admin only

const paise = z.number().int().min(0).max(100_000_000);
const picture = z.string().trim().max(500).regex(/^(https:\/\/|\/img\/)/, 'Use an https:// URL or /img/ path');
const productBody = z.object({
  name: z.string().trim().min(2, 'Enter a name').max(80),
  description: z.string().trim().min(10, 'Write at least 10 characters').max(1000),
  category: z.enum(['Tops', 'Bottoms']),
  image: picture,
  moreImages: z.array(picture).max(7, 'Use at most 8 pictures').optional(),
  price: paise.min(100, 'Price must be at least ₹1'),
  mrp: paise.nullable().optional(), // null = not on offer
  sizes: z.array(z.object({ size: z.string(), stock: z.number().int('Whole numbers only').min(0).max(100000) })).min(1, 'Add at least one size').max(5),
  lowStockAt: z.number().int().min(0).max(1000),
  active: z.boolean(),
});

function checkSizes({ category, sizes }) {
  if (category === undefined && sizes === undefined) return;
  const names = sizes?.map((v) => v.size) || [];
  if (!category || !names.length || new Set(names).size !== names.length || !names.every((n) => SIZES[category].includes(n)))
    fail(400, category ? `${category} sizes are ${SIZES[category].join(', ')}` : 'Send category and sizes together');
}

function checkMrp({ mrp, price }) {
  if (mrp != null && mrp <= price) {
    const message = 'The original price must be higher than the selling price';
    throw new HttpError(400, message, { mrp: message });
  }
}

admin.get('/summary', async (_req, res) => res.json(await dashboard()));

admin.post('/images/auth', (_req, res) => res.json(uploadAuth()));

admin.get('/storefront', async (_req, res) => res.json({ storefront: await getStorefront(), defaults: DEFAULTS }));
admin.put('/storefront', async (req, res) => {
  await saveStorefront(parse(storefrontBody, req.body));
  res.json({ storefront: await getStorefront() });
});

admin.get('/products', async (_req, res) => {
  await assignMissingCodes();
  res.json({ products: await Product.find().sort({ createdAt: -1 }) });
});
admin.post('/products', async (req, res) => {
  const body = parse(productBody, req.body);
  checkSizes(body);
  checkMrp(body);
  res.status(201).json({ product: await Product.create({ ...body, code: await nextProductCode() }) });
});
admin.patch('/products/:id', async (req, res) => {
  const body = parse(productBody.partial(), req.body);
  checkSizes(body);
  const current = await Product.findById(checkId(req.params.id));
  if (!current) fail(404, 'Product not found');
  if (body.price !== undefined || body.mrp !== undefined) checkMrp({ mrp: current.mrp, price: current.price, ...body });
  const p = await Product.findByIdAndUpdate(current._id, body, { returnDocument: 'after', runValidators: true });
  if (!p) fail(404, 'Product not found');
  res.json({ product: p });
});

// The subsections of the order list. An order can be in more than one: a shipped order may also be paid.
const SECTIONS = {
  all: {},
  new: { status: 'placed' },
  confirmed: { status: 'confirmed' },
  shipped: { status: 'shipped' },
  delivered: { status: 'delivered' },
  paid: { paymentStatus: 'paid' },
  unpaid: { paymentStatus: 'pending', status: { $ne: 'cancelled' } },
  cancelled: { status: 'cancelled' },
  refunds: { paymentStatus: { $in: ['refund_due', 'refunded'] } },
};
admin.get('/orders', async (req, res) => {
  const { section, q } = parse(z.object({
    section: z.enum(Object.keys(SECTIONS)).default('all'),
    q: z.string().trim().max(60).optional(),
  }), req.query);
  const search = q ? await orderSearch(q) : {};
  const within = (name) => ({ $and: [SECTIONS[name], search] });
  const names = Object.keys(SECTIONS);
  const [orders, ...counts] = await Promise.all([Order.find(within(section)).sort({ createdAt: -1 }).limit(200), ...names.map((name) => Order.countDocuments(within(name)))]);
  res.json({ orders: await withCodes(orders), counts: Object.fromEntries(names.map((name, i) => [name, counts[i]])) });
});

const PREVIOUS = { confirmed: 'placed', shipped: 'confirmed', delivered: 'shipped' };
admin.patch('/orders/:id', async (req, res) => {
  const { status, note } = parse(z.object({
    status: z.enum(['confirmed', 'shipped', 'delivered', 'cancelled', 'refunded']),
    note: z.string().trim().max(200).default(''),
  }), req.body);
  const order = await Order.findById(checkId(req.params.id));
  if (!order) fail(404, 'Order not found');

  if (status === 'cancelled')
    return res.json({ order: await cancelOrder(order, note || 'Cancelled by store', ['placed', 'confirmed']) });

  if (status === 'refunded') { // records a refund made in the gateway dashboard
    const o = await Order.findOneAndUpdate({ _id: order._id, paymentStatus: 'refund_due' },
      { paymentStatus: 'refunded', $push: { timeline: { status: 'refunded', note } } }, { returnDocument: 'after' });
    return res.json({ order: o || fail(409, 'No refund is due on this order') });
  }

  if (order.paymentMethod === 'online' && order.paymentStatus !== 'paid') fail(409, 'This order has not been paid yet');
  const set = { status };
  if (status === 'delivered' && order.paymentMethod === 'cod') set.paymentStatus = 'paid';
  const o = await Order.findOneAndUpdate({ _id: order._id, status: PREVIOUS[status] },
    { ...set, $push: { timeline: { status, note } } }, { returnDocument: 'after' });
  res.json({ order: o || fail(409, `An order must be "${PREVIOUS[status]}" before it can be "${status}"`) });
});

admin.get('/reviews', async (_req, res) =>
  res.json({ reviews: await Review.find().sort({ createdAt: -1 }).limit(200).populate('product', 'name code image active') }));
admin.delete('/reviews/:id', async (req, res) => {
  const r = await Review.findByIdAndDelete(checkId(req.params.id));
  res.json({ ok: Boolean(r) || fail(404, 'Review not found') });
});

const couponBody = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, 'Use 3–20 letters or numbers'),
  type: z.enum(['percent', 'flat']),
  value: z.number().int('Use a whole number').min(1, 'Enter how much to take off'),
  minSubtotal: paise.default(0),
  maxDiscount: paise.default(0),
  usageLimit: z.number().int().min(0).default(0),
}).refine((c) => c.type !== 'percent' || c.value <= 90, { path: ['value'], message: 'Percent must be 90 or less' });

admin.get('/coupons', async (_req, res) => res.json({ coupons: await Coupon.find().sort({ createdAt: -1 }) }));
admin.post('/coupons', async (req, res) => {
  const body = parse(couponBody, req.body);
  if (await Coupon.exists({ code: body.code })) fail(409, 'That code already exists');
  res.status(201).json({ coupon: await Coupon.create(body) });
});
admin.patch('/coupons/:id', async (req, res) => {
  const { active } = parse(z.object({ active: z.boolean() }), req.body);
  const c = await Coupon.findByIdAndUpdate(checkId(req.params.id), { active }, { returnDocument: 'after' });
  res.json({ coupon: c || fail(404, 'Code not found') });
});

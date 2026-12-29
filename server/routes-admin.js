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
import { escapeRegex } from './http.js';
import { codeQuery } from './product-code.js';
import { inTransaction } from './db.js';
import { prepareInvoices, issueInvoice } from './invoices.js';
import { refundOrder } from './refunds.js';
import { expireUnpaid } from './unpaid.js';
import { emailOrder } from './order-emails.js';
import { pageNumber, pageInfo } from './page.js';

export const admin = Router();
admin.use(requireAdmin); // every route below is admin only

const PER_PAGE = 25;
const pageOf = async (model, filter, page, sort = { createdAt: -1, _id: -1 }) => {
  const [list, total] = await Promise.all([model.find(filter).sort(sort).skip((page - 1) * PER_PAGE).limit(PER_PAGE), model.countDocuments(filter)]);
  return { list, ...pageInfo(page, PER_PAGE, total) };
};
const listQuery = { page: pageNumber, q: z.string().trim().max(60).optional() };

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
  hsn: z.string().trim().regex(/^(\d{4}|\d{6}|\d{8})$/, 'Use 4, 6 or 8 digits').nullable().optional(), // null = guessed from the name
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

admin.get('/products', async (req, res) => {
  const { page, q } = parse(z.object(listQuery), req.query);
  await assignMissingCodes();
  // Every word typed must match something about the product.
  const word = (w) => {
    const part = new RegExp(escapeRegex(w), 'i'), code = codeQuery(w);
    return { $or: [{ name: part }, { category: part }, { description: part }, { code: part }, ...(code ? [code] : []),
      ...(/^\d{1,6}$/.test(w) ? [{ price: w * 100 }] : []), ...(/^hidden$/i.test(w) ? [{ active: false }] : [])] };
  };
  const { list, ...info } = await pageOf(Product, q ? { $and: q.split(/\s+/).map(word) } : {}, page);
  res.json({ products: list, ...info });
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
  refunds: { paymentStatus: { $in: ['refund_due', 'refund_processing', 'refunded'] } },
};
admin.get('/orders', async (req, res) => {
  const { section, q, page } = parse(z.object({
    ...listQuery,
    section: z.enum(Object.keys(SECTIONS)).default('all'),
  }), req.query);
  await expireUnpaid();
  const search = q ? await orderSearch(q) : {};
  const within = (name) => ({ $and: [SECTIONS[name], search] });
  const names = Object.keys(SECTIONS);
  const [{ list, ...info }, ...counts] = await Promise.all([pageOf(Order, within(section), page), ...names.map((name) => Order.countDocuments(within(name)))]);
  res.json({ orders: await withCodes(list), ...info, counts: Object.fromEntries(names.map((name, i) => [name, counts[i]])) });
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

  if (status === 'refunded') return res.json({ order: await refundOrder(order, note) }); // sends the money back through Razorpay

  if (order.paymentMethod === 'online' && order.paymentStatus !== 'paid') fail(409, 'This order has not been paid yet');
  const set = { status };
  if (status === 'delivered' && order.paymentMethod === 'cod') set.paymentStatus = 'paid';
  if (status === 'shipped') await prepareInvoices();
  // The invoice number is given out with the "shipped" status, so numbers have no gaps.
  const o = await inTransaction(async (session) => {
    const updated = await Order.findOneAndUpdate({ _id: order._id, status: PREVIOUS[status] },
      { ...set, $push: { timeline: { status, note } } }, { returnDocument: 'after', session });
    if (!updated) fail(409, `An order must be "${PREVIOUS[status]}" before it can be "${status}"`);
    return status === 'shipped' ? issueInvoice(updated, session) : updated;
  });
  if (status !== 'confirmed') await emailOrder(o, status);
  res.json({ order: o });
});

admin.get('/reviews', async (req, res) => {
  const { page } = parse(z.object(listQuery), req.query);
  const { list, ...info } = await pageOf(Review, {}, page);
  res.json({ reviews: await Review.populate(list, { path: 'product', select: 'name code image active' }), ...info });
});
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

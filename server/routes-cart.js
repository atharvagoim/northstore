import { Router } from 'express';
import { z } from 'zod';
import { Product, User } from './models.js';
import { parse, fail, objectId, checkId } from './http.js';
import { requireUser } from './auth.js';

const MAX_QTY = 10, MAX_LINES = 30; // the same limits as an order

export const cart = Router(); // requireUser is per route, because POST /cart/quote is open to visitors

const qty = z.number().int().min(1).max(MAX_QTY);
const line = z.object({ productId: objectId, size: z.string().min(1).max(4), qty });

// Products that were deactivated stay in the list, so the cart page can say they are unavailable.
async function list(userId) {
  const { cart: lines = [] } = await User.findById(userId).select('cart').lean();
  return lines.filter((l) => l.qty > 0).map((l) => ({ productId: String(l.product), size: l.size, qty: Math.min(MAX_QTY, l.qty) }));
}
const send = async (req, res) => res.json({ cart: await list(req.user._id) });

// Each step is atomic, so changes from two devices at once do not overwrite each other.
const has = (user, l) => ({ _id: user, cart: { $elemMatch: { product: l.product, size: l.size } } });
const step = (filter, update) => ({ updateOne: { filter, update } });
const pushIfMissing = (user, l) => step(
  { _id: user, cart: { $not: { $elemMatch: { product: l.product, size: l.size } } }, [`cart.${MAX_LINES - 1}`]: { $exists: false } },
  { $push: { cart: l } });

cart.get('/', requireUser, send);

// Called after signing in. Items in both carts keep the higher quantity, so signing in twice never doubles them.
cart.post('/merge', requireUser, async (req, res) => {
  const { items } = parse(z.object({ items: z.array(line).max(MAX_LINES) }), req.body);
  const products = new Map((await Product.find({ _id: { $in: items.map((i) => i.productId) } }).select('sizes')).map((p) => [p.id, p]));
  const steps = items.flatMap((i) => {
    const p = products.get(i.productId);
    if (!p?.sizes.some((v) => v.size === i.size)) return [];
    const l = { product: p._id, size: i.size, qty: i.qty };
    return [pushIfMissing(req.user._id, l), step(has(req.user._id, l), { $max: { 'cart.$.qty': l.qty } })];
  });
  if (steps.length) await User.bulkWrite(steps);
  await send(req, res);
});

cart.post('/items', requireUser, async (req, res) => {
  const i = parse(line, req.body);
  const p = await Product.findOne({ _id: i.productId, active: true }).select('sizes');
  if (!p) fail(404, 'Product not found');
  if (!p.sizes.some((v) => v.size === i.size)) fail(400, 'That size is not available');
  const l = { product: p._id, size: i.size, qty: i.qty };
  // The line is created first, at 0, so two devices adding the same new item both count.
  await User.bulkWrite([
    pushIfMissing(req.user._id, { ...l, qty: 0 }),
    step(has(req.user._id, l), { $inc: { 'cart.$.qty': l.qty } }),
    step({ _id: req.user._id, cart: { $elemMatch: { product: l.product, size: l.size, qty: { $gt: MAX_QTY } } } }, { $set: { 'cart.$.qty': MAX_QTY } }),
  ]);
  const lines = await list(req.user._id);
  if (!lines.some((x) => x.productId === p.id && x.size === l.size)) fail(400, `Your cart can hold at most ${MAX_LINES} different items`);
  res.json({ cart: lines });
});

cart.put('/items/:id/:size', requireUser, async (req, res) => {
  const body = parse(z.object({ qty }), req.body);
  await User.updateOne(has(req.user._id, { product: checkId(req.params.id), size: req.params.size }), { $set: { 'cart.$.qty': body.qty } });
  await send(req, res);
});
cart.delete('/items/:id/:size', requireUser, async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $pull: { cart: { product: checkId(req.params.id), size: req.params.size } } });
  await send(req, res);
});
cart.delete('/', requireUser, async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $set: { cart: [] } });
  await send(req, res);
});

// After an order. The order already exists, so a problem here is logged instead of failing it.
export async function removeOrdered(userId, lines) {
  try { await User.bulkWrite(lines.map((l) => step({ _id: userId }, { $pull: { cart: { product: l.product, size: l.size } } }))); }
  catch (e) { console.error('Could not remove ordered items from the cart', e); }
}

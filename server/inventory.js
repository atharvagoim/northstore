import { Product, Coupon, Order } from './models.js';
import { fail } from './http.js';

const release = (lines) =>
  Promise.all(lines.map((l) => Product.updateOne({ _id: l.product, 'sizes.size': l.size }, { $inc: { 'sizes.$.stock': l.qty } })));

// Each decrement is conditional, so two buyers can never take the same last unit.
// If any step fails, earlier steps are undone.
export async function reserve(lines, coupon) {
  const done = [];
  try {
    for (const l of lines) {
      const r = await Product.updateOne(
        { _id: l.product, active: true, sizes: { $elemMatch: { size: l.size, stock: { $gte: l.qty } } } },
        { $inc: { 'sizes.$.stock': -l.qty } });
      if (!r.modifiedCount) fail(409, `${l.name} (${l.size}) just went out of stock`);
      done.push(l);
    }
    if (coupon) {
      const filter = { _id: coupon._id, active: true };
      if (coupon.usageLimit) filter.used = { $lt: coupon.usageLimit };
      const r = await Coupon.updateOne(filter, { $inc: { used: 1 } });
      if (!r.modifiedCount) fail(409, 'That discount code has just been used up');
    }
  } catch (e) { await release(done); throw e; }
}

export async function unreserve(lines, couponCode) {
  await release(lines);
  if (couponCode) await Coupon.updateOne({ code: couponCode, used: { $gt: 0 } }, { $inc: { used: -1 } });
}

// Atomic status change: only the request that wins the transition restores stock.
export async function cancelOrder(order, note, allowedFrom) {
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: { $in: allowedFrom } },
    [{ $set: {
      status: 'cancelled',
      paymentStatus: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, 'refund_due', '$paymentStatus'] },
      timeline: { $concatArrays: ['$timeline', [{ status: 'cancelled', note: { $literal: note }, at: new Date() }]] },
    } }],
    { returnDocument: 'after', updatePipeline: true });
  if (!updated) fail(409, 'This order can no longer be cancelled');
  if (!updated.sample) await unreserve(updated.items, updated.couponCode);
  return updated;
}

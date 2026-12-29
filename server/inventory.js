import { Product, Coupon, Order } from './models.js';
import { fail } from './http.js';
import { inTransaction } from './db.js';
import { emailOrder } from './order-emails.js';

// Call inside a transaction. Each decrement is conditional, so two buyers can never take the same last unit.
export async function reserve(lines, coupon, session) {
  for (const l of lines) {
    const r = await Product.updateOne(
      { _id: l.product, active: true, sizes: { $elemMatch: { size: l.size, stock: { $gte: l.qty } } } },
      { $inc: { 'sizes.$.stock': -l.qty } }, { session });
    if (!r.modifiedCount) fail(409, `${l.name} (${l.size}) just went out of stock`);
  }
  if (coupon) {
    const filter = { _id: coupon._id, active: true };
    if (coupon.usageLimit) filter.used = { $lt: coupon.usageLimit };
    const r = await Coupon.updateOne(filter, { $inc: { used: 1 } }, { session });
    if (!r.modifiedCount) fail(409, 'That discount code has just been used up');
  }
}

async function unreserve(lines, couponCode, session) {
  for (const l of lines) await Product.updateOne({ _id: l.product, 'sizes.size': l.size }, { $inc: { 'sizes.$.stock': l.qty } }, { session });
  if (couponCode) await Coupon.updateOne({ code: couponCode, used: { $gt: 0 } }, { $inc: { used: -1 } }, { session });
}

// The status change and the returned stock are saved together. `only` adds conditions, such as "still unpaid".
export async function cancelOrder(order, note, allowedFrom, only = {}) {
  const cancelled = await inTransaction(async (session) => {
    const updated = await Order.findOneAndUpdate(
      { _id: order._id, status: { $in: allowedFrom }, ...only },
      [{ $set: {
        status: 'cancelled',
        paymentStatus: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, 'refund_due', '$paymentStatus'] },
        timeline: { $concatArrays: ['$timeline', [{ status: 'cancelled', note: { $literal: note }, at: new Date() }]] },
      } }],
      { returnDocument: 'after', updatePipeline: true, session });
    if (!updated) fail(409, 'This order can no longer be cancelled');
    if (!updated.sample) await unreserve(updated.items, updated.couponCode, session);
    return updated;
  });
  await emailOrder(cancelled, 'cancelled');
  return cancelled;
}

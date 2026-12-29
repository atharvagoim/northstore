import { Order } from './models.js';
import { fail } from './http.js';
import { createRefund, getRefund, fullyRefunded } from './payments.js';
import { emailOrder } from './order-emails.js';

const OPEN = ['refund_due', 'refund_processing'];
const move = (order, from, set, status, note) => Order.findOneAndUpdate({ _id: order._id, paymentStatus: { $in: from } },
  { ...set, $push: { timeline: { status, note } } }, { returnDocument: 'after' });

async function finished(order, note, refundId) {
  const done = await move(order, OPEN, { paymentStatus: 'refunded', ...(refundId && { gatewayRefundId: refundId }) }, 'refunded', note);
  if (done) await emailOrder(done, 'refunded');
  return done || Order.findById(order._id);
}
// A failed refund gets a new attempt number, because Razorpay answers a repeated one with the same failure.
const failed = (order, refundId) => Order.findOneAndUpdate(
  { _id: order._id, paymentStatus: { $in: OPEN }, failedRefunds: { $ne: refundId } },
  { paymentStatus: 'refund_due', $unset: { gatewayRefundId: '' }, $push: { failedRefunds: refundId, timeline: { status: 'refund_failed', note: 'Razorpay could not make the refund. Try again.' } } },
  { returnDocument: 'after' });

async function settle(order, refund) {
  if (refund.status === 'processed') return finished(order, `Refunded via Razorpay (${refund.id})`, refund.id);
  if (refund.status === 'failed') return (await failed(order, refund.id)) || Order.findById(order._id);
  const waiting = await Order.findOneAndUpdate({ _id: order._id, paymentStatus: { $in: OPEN }, gatewayRefundId: { $ne: refund.id } },
    { paymentStatus: 'refund_processing', gatewayRefundId: refund.id, $push: { timeline: { status: 'refund_processing', note: 'Refund started with Razorpay' } } }, { returnDocument: 'after' });
  return waiting || Order.findById(order._id);
}

// Starts the refund, or checks one that is on its way. The key is the same until an attempt has definitely
// failed, so pressing the button twice or losing the connection can never refund twice.
export async function refundOrder(order, note) {
  if (!OPEN.includes(order.paymentStatus)) fail(409, 'No refund is due on this order');
  if (!order.gatewayPaymentId) return finished(order, note || 'Marked as refunded'); // nothing to refund at Razorpay
  if (order.gatewayRefundId) return settle(order, await getRefund(order.gatewayPaymentId, order.gatewayRefundId));
  let refund;
  try { refund = await createRefund(order.gatewayPaymentId, order.total, `refund-${order.id}-${order.failedRefunds.length}`); }
  catch (e) {
    if (e.refused && await fullyRefunded(order.gatewayPaymentId)) return finished(order, 'Already refunded in the Razorpay dashboard');
    throw e;
  }
  return settle(order, refund);
}

// From the webhook. A part refund made in the dashboard does not close the order.
export async function recordRefund(refund) {
  const order = await Order.findOne({ gatewayPaymentId: refund.payment_id, paymentStatus: { $in: OPEN } });
  if (order && refund.amount >= order.total) await settle(order, refund);
}

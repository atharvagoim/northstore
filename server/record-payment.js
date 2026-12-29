import { Order } from './models.js';

// Used by both the browser callback and the webhook, in either order.
// Money that arrives for a cancelled order is flagged for refund.
export async function recordPayment(gatewayOrderId, paymentId) {
  const updated = await Order.findOneAndUpdate(
    { gatewayOrderId, paymentStatus: 'pending' },
    [{ $set: {
      gatewayPaymentId: { $literal: paymentId },
      paymentStatus: { $cond: [{ $eq: ['$status', 'cancelled'] }, 'refund_due', 'paid'] },
      timeline: { $concatArrays: ['$timeline', [{ status: 'paid', note: 'Payment received via Razorpay', at: new Date() }]] },
    } }],
    { returnDocument: 'after', updatePipeline: true });
  return updated || Order.findOne({ gatewayOrderId });
}

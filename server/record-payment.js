import { Order } from './models.js';
import { emailOrder } from './order-emails.js';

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
  if (updated) await emailOrder(updated, updated.status === 'cancelled' ? 'paid_late' : 'paid');
  return updated || Order.findOne({ gatewayOrderId });
}

import { Order } from './models.js';
import { PAY_WITHIN_MINUTES } from '../src/payment-window.js';
import { cancelOrder } from './inventory.js';
import { gatewayPayment, paymentsEnabled } from './payments.js';
import { recordPayment } from './record-payment.js';

async function settle(order) {
  if (order.gatewayOrderId) {
    // Ask Razorpay first, in case the money arrived and we were not told.
    const payment = await gatewayPayment(order.gatewayOrderId);
    if (payment?.status === 'captured') return recordPayment(order.gatewayOrderId, payment.id);
    if (payment) return; // authorised but not captured yet: leave it for the next check
  }
  await cancelOrder(order, `Not paid within ${PAY_WITHIN_MINUTES} minutes`, ['placed'], { paymentStatus: 'pending' });
}

let last = 0;
// Cancels online orders that were never paid. Runs at most once a minute, before stock or orders are shown.
// If Razorpay cannot be reached the order is left alone and checked again later.
export async function expireUnpaid({ now = false } = {}) {
  if (!paymentsEnabled() || (!now && Date.now() - last < 60e3)) return;
  last = Date.now();
  try {
    const stale = await Order.find({ paymentStatus: 'pending', paymentMethod: 'online', status: 'placed', sample: { $ne: true },
      createdAt: { $lt: new Date(Date.now() - PAY_WITHIN_MINUTES * 60e3) } }).sort({ createdAt: 1 }).limit(10);
    const results = await Promise.allSettled(stale.map(settle));
    for (const r of results) if (r.status === 'rejected' && r.reason.status !== 409) console.error('Could not check an unpaid order:', r.reason.message);
  } catch (e) { console.error('Could not check unpaid orders:', e.message); }
}

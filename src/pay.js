import { api } from './lib.jsx';
import { payBy } from './payment-window.js';

const loadRazorpay = () => new Promise((resolve, reject) => {
  if (window.Razorpay) return resolve();
  const s = document.createElement('script');
  s.src = 'https://checkout.razorpay.com/v1/checkout.js';
  s.onload = resolve;
  s.onerror = () => reject(new Error('Could not load the payment window'));
  document.head.appendChild(s);
});

// Returns a message for the order page. The order already exists, so a failed payment can be retried there.
export async function payForOrder(order, config) {
  const seconds = Math.floor((payBy(order) - Date.now()) / 1000);
  if (seconds < 30) return 'The time to pay for this order has run out. Please order again.';
  try {
    await loadRazorpay();
    return await new Promise((resolve) => new window.Razorpay({
      key: config.razorpayKeyId, order_id: order.gatewayOrderId, amount: order.total, currency: 'INR', name: 'Northstore', timeout: seconds,
      prefill: { name: order.customer.name, email: order.customer.email, contact: order.customer.phone },
      handler: (r) => api(`/orders/${order._id}/verify-payment`, { method: 'POST', body: { paymentId: r.razorpay_payment_id, signature: r.razorpay_signature } })
        .then(({ order: o }) => resolve(o.paymentStatus === 'paid' ? 'Payment received.' : 'Payment received for a cancelled order. A refund is due.'), (e) => resolve(e.message)),
      modal: { ondismiss: () => resolve('Order placed. Payment is pending.') },
    }).open());
  } catch (e) { return `${e.message}. Your order is saved; you can try the payment again on this page.`; }
}

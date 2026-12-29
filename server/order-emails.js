import { sendEmail, siteLink } from './email.js';
import { PAY_WITHIN_MINUTES } from '../src/payment-window.js';

const rupees = (paise) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const items = (o) => [...o.items.map((l) => `${l.name} (${l.size}) × ${l.qty}: ${rupees(l.lineTotal)}`), `Total: ${rupees(o.total)}`].join('\n');
const MESSAGES = {
  placed: (o) => ['We have your order', ['Thank you for your order. You will pay in cash when it arrives.', items(o)]],
  paid: (o) => ['Payment received', ['Thank you. We have received your payment and will confirm your order soon.', items(o)]],
  paid_late: (o) => ['Payment received for a cancelled order', [`Your payment of ${rupees(o.total)} arrived after the order was cancelled. We will refund it to your original payment method.`]],
  shipped: (o) => ['Your order is on its way', ['We have sent your order. The invoice is on the order page.', items(o)]],
  delivered: () => ['Your order was delivered', ['Your order has been delivered. We hope you like it. You can review the products on their pages.']],
  cancelled: (o) => ['Your order was cancelled', [
    o.timeline.at(-1)?.note.startsWith('Not paid') ? `We did not receive a payment within ${PAY_WITHIN_MINUTES} minutes, so the order was cancelled. You have not been charged.` : 'Your order has been cancelled.',
    ...(o.paymentStatus === 'refund_due' ? [`We will refund ${rupees(o.total)} to your original payment method.`] : [])]],
  refunded: (o) => ['Your refund has been made', [`We have refunded ${rupees(o.total)}. Your bank may take a few working days to show it.`]],
};

// Sample orders belong to made-up people and never send anything.
export async function emailOrder(order, kind) {
  if (order.sample || !order.customer.email) return false;
  const [subject, lines] = MESSAGES[kind](order);
  return sendEmail({ to: order.customer.email, subject: `${subject} (${order.orderNo})`, lines: [`Hello ${order.customer.name},`, ...lines],
    button: { text: 'View your order', url: siteLink(`/orders/${order.id}`) } });
}

import { FREE_SHIPPING_FROM, SHIPPING_FEE } from '../pricing.js';
import { ZONES } from '../../src/delivery.js';

const rupees = (paise) => `₹${paise / 100}`;

// What the support assistant knows about store policy. Edit the text and restart; there is nothing to retrain.
// The returns group is also shown to customers on the /policies page.
// `keywords` are other words customers may use for the topic.

// DRAFT: the store owner must confirm these terms. They are not enforced anywhere else in the app.
export const returnsPolicies = [
  { title: 'Returns', keywords: 'send back unhappy change mind wrong item policy days window tags worn washed',
    text: 'You can return an item within 7 days of delivery if it is unworn, unwashed and still has its tags. You pay a ₹79 return shipping fee, unless the item is damaged, defective or wrong, in which case the return is free.' },
  { title: 'Exchanges', keywords: 'swap different size does not fit too small big tight loose replace',
    text: 'You can exchange an item for another size of the same product within 7 days of delivery, if that size is in stock and the item is unworn with its tags. The first exchange on an order is free.' },
  { title: 'Refunds', keywords: 'money back refunded when long bank upi card cash',
    text: 'We make refunds within 5 to 7 working days after a returned item is received and checked. Online payments are refunded to the original payment method. Cash on delivery orders are refunded by UPI or bank transfer. The original shipping fee is refunded only if the item was damaged, defective or wrong.' },
  { title: 'Damaged, defective or wrong items', keywords: 'broken torn hole stain fault faulty missing incorrect quality problem',
    text: 'Tell us about a damaged, defective or wrong item within 48 hours of delivery, with your order number and photos. We will replace it, or refund it in full if a replacement is not in stock.' },
  { title: 'How to start a return or exchange', keywords: 'request raise begin contact support human person email help process steps',
    text: 'Contact us with your order number (shown in My orders), the item and size, and the reason. Returns and exchanges cannot be started through the website or support chat.' },
];

// These describe how the store really works. Keep them in step with the code.
const facts = [
  { title: 'Shipping cost', keywords: 'delivery charge fee free shipping price pay',
    text: `Shipping costs ${rupees(SHIPPING_FEE)}. It is free when the order comes to ${rupees(FREE_SHIPPING_FROM)} or more after any discount.` },
  { title: 'Delivery time', keywords: 'ship arrive reach long days when estimate pin pincode city mumbai fast',
    text: `Orders ship from Mumbai and are delivered within India. Estimated working days, not counting Sundays: ${ZONES.map((z) => `${z.area} ${z.days.join('–')}`).join('; ')}. Remote areas are Himachal Pradesh, Jammu and Kashmir, Ladakh, the North-East, the islands and army post. These are estimates, not guarantees, and public holidays can add time. Each product page has a PIN code box that shows dates.` },
  { title: 'Cancelling an order', keywords: 'cancel stop change mistake order placed confirmed',
    text: 'Customers can cancel an order themselves in My orders while its status is "placed". Once it is confirmed they must contact the store, and once it has shipped it can no longer be cancelled. If a cancelled order was already paid for online, it is marked for a refund.' },
  { title: 'Payment', keywords: 'pay cod cash upi card razorpay online method tax gst',
    text: 'Payment is by cash on delivery, or online through Razorpay when that option is shown at checkout. An online order that is not paid within 30 minutes is cancelled automatically. Prices include tax.' },
  { title: 'Tracking an order', keywords: 'track where status shipped order my activity',
    text: 'Signed-in customers can see the status and activity of each order in My orders. The stages are placed, confirmed, shipped and delivered.' },
  { title: 'Ordering, discounts and limits', keywords: 'account sign checkout coupon code promo maximum quantity limit bulk',
    text: 'An account is needed to check out. Discount codes are entered in the cart, one per order. Each order can have at most 10 of the same product and size.' },
  { title: 'Sizes', keywords: 'size chart fit measurement waist small medium large',
    text: 'Tops come in S, M, L, XL and XXL. Bottoms are sold by waist size: 30, 32, 34, 36 and 38. The store has no detailed measurement chart.' },
];

export const policies = [...returnsPolicies, ...facts];

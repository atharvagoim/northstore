import { Product, Coupon } from './models.js';
import { fail } from './http.js';
import { likelyHsn } from '../src/hsn.js';

export const FREE_SHIPPING_FROM = 99900; // paise
export const SHIPPING_FEE = 7900;

export function couponDiscount(coupon, subtotal) {
  let d = coupon.type === 'percent' ? Math.floor((subtotal * coupon.value) / 100) : coupon.value;
  if (coupon.maxDiscount) d = Math.min(d, coupon.maxDiscount);
  return Math.min(d, subtotal);
}

async function findCoupon(code, subtotal) {
  const c = await Coupon.findOne({ code: code.trim().toUpperCase(), active: true });
  if (!c) fail(400, 'That discount code is not valid');
  if (c.expiresAt && c.expiresAt < new Date()) fail(400, 'That discount code has expired');
  if (c.usageLimit && c.used >= c.usageLimit) fail(400, 'That discount code has been fully used');
  if (subtotal < c.minSubtotal) fail(400, `That code needs a subtotal of at least ₹${c.minSubtotal / 100}`);
  return c;
}

// The only place totals are calculated. The client sends product IDs and quantities;
// names, prices and discounts always come from the database.
export async function priceCart(items, couponCode) {
  const wanted = new Map(); // one line per product and size
  for (const { productId, size, qty } of items) {
    const key = `${productId}:${size}`;
    wanted.set(key, { productId, size, qty: (wanted.get(key)?.qty || 0) + qty });
  }

  const products = await Product.find({ _id: { $in: items.map((i) => i.productId) }, active: true });
  const byId = new Map(products.map((p) => [p.id, p]));

  const lines = [...wanted.values()].map(({ productId, size, qty }) => {
    const p = byId.get(productId);
    if (!p) fail(400, 'A product in your cart is no longer available. Please remove it.');
    const variant = p.sizes.find((v) => v.size === size);
    if (!variant) fail(400, `${p.name} is not available in size ${size}`);
    if (qty > 10) fail(400, `You can buy at most 10 of ${p.name} (${size})`);
    if (qty > variant.stock) fail(409, variant.stock ? `Only ${variant.stock} left of ${p.name} in size ${size}` : `${p.name} is out of stock in size ${size}`);
    return { product: p._id, name: p.name, size, image: p.image, price: p.price, qty, lineTotal: p.price * qty, hsn: p.hsn || likelyHsn(p) };
  });

  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  let discount = 0, coupon = null, couponError = null;
  if (couponCode) {
    try { coupon = await findCoupon(couponCode, subtotal); discount = couponDiscount(coupon, subtotal); }
    catch (e) { couponError = e; }
  }
  const shipping = subtotal - discount >= FREE_SHIPPING_FROM ? 0 : SHIPPING_FEE;
  return { lines, subtotal, discount, shipping, total: subtotal - discount + shipping, coupon, couponError };
}

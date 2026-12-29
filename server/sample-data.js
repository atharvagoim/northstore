import bcrypt from 'bcryptjs';
import { User, Product, Review, Order } from './models.js';
import { moreProducts } from './seed-data.js';
import { assignMissingCodes } from './product-code.js';
import { couponDiscount, FREE_SHIPPING_FROM, SHIPPING_FEE } from './pricing.js';

// Made-up people for demos. example.com addresses never reach a real inbox.
const users = [
  ['Aarav', '12 Sample Street', 'Mumbai', 'Maharashtra', '400001'],
  ['Priya', '34 Example Road', 'Pune', 'Maharashtra', '411001'],
  ['Kabir', '56 Demo Lane', 'New Delhi', 'Delhi', '110001'],
  ['Neha', '78 Placeholder Avenue', 'Bengaluru', 'Karnataka', '560001'],
  ['Rohan', '90 Test Nagar', 'Kolkata', 'West Bengal', '700001'],
].map(([first, address, city, state, pincode], i) => ({ name: `${first} Sample`, email: `${first.toLowerCase()}@example.com`, phone: `900000000${i}`, address, city, state, pincode }));
export const sampleEmails = users.map((u) => u.email);

// [product, user index, rating, comment]
const reviews = [
  ['Classic Crew Tee', 0, 5, 'Soft fabric and a proper regular fit. Bought a second one.'],
  ['Classic Crew Tee', 1, 4, 'Good everyday tee. Slightly longer than I expected.'],
  ['Classic Crew Tee', 3, 4, 'Holds its shape after a few washes.'],
  ['Pique Polo', 2, 4, 'Breathable and the collar keeps its shape.'],
  ['Pique Polo', 4, 5, 'Smart without feeling stiff. The fit is spot on.'],
  ['Oxford Shirt', 3, 5, 'Works for the office and weekends. Neat stitching.'],
  ['Oxford Shirt', 4, 3, 'Nice shirt, but it needs ironing after every wash.'],
  ['Heavyweight Hoodie', 0, 5, 'Very warm, and the hood is nice and thick.'],
  ['Heavyweight Hoodie', 2, 4, 'Great quality. A bit too warm for Mumbai though.'],
  ['Crew Sweatshirt', 1, 4, 'Comfortable and not too heavy.'],
  ['Crew Sweatshirt', 3, 3, 'Good fabric, but the sleeves are short on me.'],
  ['Slim Fit Jeans', 2, 4, 'Good stretch. Go one size up if you like more room.'],
  ['Slim Fit Jeans', 3, 2, 'Too slim around the thigh for me.'],
  ['Everyday Chinos', 4, 5, 'Smart enough for work and comfortable all day.'],
  ['Everyday Chinos', 0, 4, 'Nice taper. The colour is slightly lighter than I expected.'],
  ['Fleece Joggers', 0, 4, 'Cosy, and the zip pocket is handy.'],
  ['Fleece Joggers', 4, 5, 'I wear these every evening. Very soft inside.'],
  ['Cargo Pants', 1, 4, 'Roomy pockets and a relaxed fit, as described.'],
  ['Cotton Shorts', 2, 5, 'Light and comfortable for hot days.'],
  ['Cotton Shorts', 1, 3, 'Fine for home, but I would like deeper pockets.'],
  ['Long-Sleeve Henley', 0, 5, 'Looks great on its own or under a jacket.'],
  ['Long-Sleeve Henley', 2, 4, 'Soft and slightly stretchy. Good length.'],
  ['Breton Stripe Tee', 1, 5, 'The stripes line up neatly at the sides.'],
  ['Linen Resort Shirt', 3, 5, 'Perfect for humid weather. It creases, but that is linen.'],
  ['Linen Resort Shirt', 4, 4, 'Airy and relaxed. Runs slightly large.'],
  ['Check Overshirt', 2, 4, 'A useful layer for winter evenings.'],
  ['Pocket Tee', 4, 3, 'Good colour. The pocket sits a little high.'],
  ['Straight Fit Jeans', 1, 5, 'Finally a pair with enough room in the leg.'],
  ['Straight Fit Jeans', 0, 4, 'Sturdy denim that softened after two washes.'],
  ['Linen Trousers', 3, 4, 'Cool and comfortable. The drawstring helps.'],
  ['Side-Stripe Track Pants', 2, 4, 'Good for the gym and for travelling.'],
  ['Corduroy Trousers', 4, 5, 'Lovely texture and a clean fit.'],
  ['Denim Shorts', 0, 2, 'Decent denim, but stiffer than I like.'],
];

// Orders still in progress: [user index, status, payment method, days ago, [[product, qty]], uses WELCOME10]
const openOrders = [
  [0, 'placed', 'cod', 0, [['Linen Resort Shirt', 1], ['Cotton Shorts', 2]]],
  [1, 'placed', 'online', 1, [['Heavyweight Hoodie', 1]], true],
  [2, 'confirmed', 'cod', 2, [['Pocket Tee', 1]]],
  [3, 'confirmed', 'online', 2, [['Corduroy Trousers', 1], ['Classic Crew Tee', 2]]],
  [4, 'shipped', 'online', 4, [['Check Overshirt', 1]]],
  [1, 'shipped', 'cod', 5, [['Pique Polo', 2]], true],
  [2, 'cancelled', 'cod', 6, [['Everyday Chinos', 1]]],
];
const STEPS = ['placed', 'confirmed', 'shipped', 'delivered'];
const NOTES = { cod: 'Cash on delivery', online: 'Paid online (sample)' };
const DAY = 864e5;
const ago = (days) => new Date(Date.now() - days * DAY);

// Sample orders never touch stock, coupons or the payment gateway.
async function addOrder(number, products, ids, [who, status, paymentMethod, days, wanted, welcome]) {
  const idempotencyKey = `sample-${number}`;
  if (await Order.exists({ user: ids[who], idempotencyKey })) return;
  const items = wanted.filter(([name]) => products.has(name)).map(([name, qty]) => {
    const p = products.get(name), size = p.sizes[Math.min(1 + (number % 3), p.sizes.length - 1)].size;
    return { product: p._id, name, size, image: p.image, price: p.price, qty, lineTotal: p.price * qty };
  });
  if (!items.length) return;
  const subtotal = items.reduce((n, i) => n + i.lineTotal, 0);
  const discount = welcome ? couponDiscount({ type: 'percent', value: 10, maxDiscount: 30000 }, subtotal) : 0;
  const shipping = subtotal - discount >= FREE_SHIPPING_FROM ? 0 : SHIPPING_FEE;
  const steps = status === 'cancelled' ? ['placed', 'cancelled'] : STEPS.slice(0, STEPS.indexOf(status) + 1);
  const { email, ...address } = users[who];
  await Order.create({
    sample: true, orderNo: `NS-SAMPLE-${String(number).padStart(3, '0')}`, user: ids[who], idempotencyKey, items, subtotal, discount, shipping,
    total: subtotal - discount + shipping, couponCode: welcome ? 'WELCOME10' : undefined, customer: { ...address, email }, paymentMethod, status,
    paymentStatus: paymentMethod === 'online' || status === 'delivered' ? 'paid' : 'pending',
    timeline: steps.map((s, i) => ({ status: s, note: i ? '' : NOTES[paymentMethod], at: ago(Math.max(0, days - i)) })), createdAt: ago(days),
  });
}

// Safe to repeat: only missing items are added. Existing accounts keep their password unless one is given.
export async function seedSamples(password, { withReviews = true } = {}) {
  const passwordHash = password && await bcrypt.hash(password, 10);
  const ids = [];
  for (const { name, email } of users)
    ids.push((await User.findOneAndUpdate({ email }, { $set: { name, role: 'customer', ...(passwordHash && { passwordHash }) } }, { upsert: true, returnDocument: 'after' }))._id);

  for (const p of moreProducts) await Product.updateOne({ name: p.name }, { $setOnInsert: p }, { upsert: true });
  await assignMissingCodes();
  const products = new Map((await Product.find({ name: { $in: [...reviews, ...openOrders.flatMap((o) => o[4])].map((r) => r[0]) } })).map((p) => [p.name, p]));

  // Everyone who reviewed a product has a delivered order for it, two products to an order.
  const delivered = users.flatMap((_, who) => {
    const names = reviews.filter((r) => r[1] === who).map((r) => r[0]);
    return names.flatMap((_n, i) => (i % 2 ? [] : [[who, 'delivered', (who + i) % 4 ? 'online' : 'cod', 18 + who + i * 3, names.slice(i, i + 2).map((n) => [n, 1])]]));
  });
  let number = 0;
  for (const o of [...delivered, ...openOrders]) await addOrder(++number, products, ids, o);

  if (withReviews) for (const [i, [name, who, rating, comment]] of reviews.entries()) {
    const product = products.get(name)?._id, user = ids[who];
    if (product && !(await Review.exists({ product, user })))
      await Review.create({ product, user, name: users[who].name, rating, comment, sample: true, createdAt: ago(1 + (i * 5) % 11) });
  }
  return sampleEmails;
}

// Sample products stay, like the rest of the catalogue; deactivate them in the admin panel.
export async function removeSamples() {
  const ids = await User.find({ email: { $in: sampleEmails } }).distinct('_id');
  await Order.deleteMany({ sample: true });
  await Review.deleteMany({ $or: [{ user: { $in: ids } }, { sample: true }] });
  await User.deleteMany({ _id: { $in: ids } });
}

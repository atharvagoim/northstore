import bcrypt from 'bcryptjs';
import { User, Product, Coupon } from './models.js';
import { SIZES } from './sizes.js';
import { assignMissingCodes } from './product-code.js';

// stock is listed in size order (Tops S–XXL, Bottoms 30–38)
const P = (name, category, price, stock, image, description) => ({ name, category, price: price * 100,
  sizes: SIZES[category].map((size, i) => ({ size, stock: stock[i] })), image: `/img/${image}.svg`, description });

export const products = [
  P('Classic Crew Tee', 'Tops', 499, [20, 30, 30, 18, 10], 'tee', 'Regular-fit crew neck T-shirt in soft combed cotton.'),
  P('Pique Polo', 'Tops', 899, [12, 18, 16, 9, 6], 'polo', 'Breathable cotton pique polo with a ribbed collar and two-button placket.'),
  P('Oxford Shirt', 'Tops', 1499, [8, 14, 12, 7, 3], 'shirt', 'Button-down Oxford shirt that works at the office and on the weekend.'),
  P('Heavyweight Hoodie', 'Tops', 1999, [6, 10, 11, 4, 0], 'hoodie', 'Brushed fleece hoodie with a kangaroo pocket and a double-layer hood.'),
  P('Crew Sweatshirt', 'Tops', 1299, [9, 15, 14, 8, 6], 'sweatshirt', 'Loopback cotton sweatshirt with ribbed cuffs and hem.'),
  P('Slim Fit Jeans', 'Bottoms', 1799, [10, 16, 14, 9, 6], 'jeans', 'Mid-rise slim jeans in stretch denim with five pockets.'),
  P('Everyday Chinos', 'Bottoms', 1599, [8, 12, 12, 7, 2], 'chinos', 'Tapered cotton twill chinos with a little stretch.'),
  P('Fleece Joggers', 'Bottoms', 1199, [14, 20, 18, 12, 8], 'joggers', 'Cuffed joggers with an elastic drawcord waist and zip pocket.'),
  P('Cargo Pants', 'Bottoms', 1899, [0, 9, 10, 6, 3], 'cargo', 'Relaxed-fit cargo pants with roomy side pockets.'),
  P('Cotton Shorts', 'Bottoms', 799, [15, 22, 20, 12, 7], 'shorts', 'Above-knee cotton shorts with a drawcord and side pockets.'),
];

// Added by both seed commands.
export const moreProducts = [
  P('Long-Sleeve Henley', 'Tops', 899, [10, 16, 15, 9, 5], 'henley', 'Soft cotton henley with a three-button placket and long sleeves.'),
  P('Breton Stripe Tee', 'Tops', 699, [14, 20, 18, 10, 6], 'striped', 'Midweight cotton T-shirt with woven-look navy stripes.'),
  P('Linen Resort Shirt', 'Tops', 1699, [7, 12, 12, 8, 4], 'linen', 'Short-sleeve linen shirt with a relaxed fit for warm days.'),
  P('Check Overshirt', 'Tops', 1899, [5, 9, 10, 6, 3], 'overshirt', 'Brushed cotton check overshirt to wear open or buttoned.'),
  P('Pocket Tee', 'Tops', 549, [18, 25, 22, 14, 8], 'pocket', 'Everyday cotton T-shirt with a chest pocket.'),
  P('Straight Fit Jeans', 'Bottoms', 1899, [9, 14, 15, 10, 5], 'straight', 'Straight-leg jeans in sturdy black denim with five pockets.'),
  P('Linen Trousers', 'Bottoms', 1799, [6, 11, 12, 7, 4], 'linentrousers', 'Loose linen trousers with an elastic drawstring waist.'),
  P('Side-Stripe Track Pants', 'Bottoms', 1099, [12, 18, 16, 11, 6], 'track', 'Lightweight track pants with contrast side stripes.'),
  P('Corduroy Trousers', 'Bottoms', 1999, [5, 8, 9, 6, 2], 'corduroy', 'Fine-rib corduroy trousers with a slim, clean fit.'),
  P('Denim Shorts', 'Bottoms', 999, [11, 17, 16, 9, 5], 'denimshorts', 'Knee-length denim shorts with contrast stitching.'),
];

export async function seed({ adminEmail, adminPassword }) {
  if (!adminEmail || !adminPassword || adminPassword.length < 8)
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (8+ characters)');
  await User.updateOne({ email: adminEmail.toLowerCase() },
    { $set: { name: 'Store Admin', role: 'admin', passwordHash: await bcrypt.hash(adminPassword, 10) }, $inc: { sessionVersion: 1 } }, { upsert: true });
  for (const p of [...products, ...moreProducts]) await Product.updateOne({ name: p.name }, { $setOnInsert: p }, { upsert: true });
  await assignMissingCodes();
  for (const c of [
    { code: 'WELCOME10', type: 'percent', value: 10, maxDiscount: 30000 },
    { code: 'FLAT200', type: 'flat', value: 20000, minSubtotal: 150000 },
  ]) await Coupon.updateOne({ code: c.code }, { $setOnInsert: c }, { upsert: true });
}

import { Product } from './models.js';
import { products, moreProducts } from './seed-data.js';

// The products on sale, with their sale prices in rupees. The seeded price becomes the crossed-out original.
// Run `npm run seed:sale -- --remove` before taking a product off this list, or it stays on sale.
const SALE = {
  'Oxford Shirt': 1199, 'Heavyweight Hoodie': 1499, 'Check Overshirt': 1299,
  'Slim Fit Jeans': 1399, 'Linen Trousers': 1249, 'Denim Shorts': 699,
};
const all = [...products, ...moreProducts].filter((p) => SALE[p.name]).map(({ name, price }) => ({ name, price, sale: SALE[name] * 100 }));
const run = async (steps) => (await Product.bulkWrite(steps.map(([filter, set]) => ({ updateOne: { filter, update: { $set: set } } })))).modifiedCount;

// Both only touch products whose prices are still the seeded ones, so prices set in the admin panel are kept.
export const startSale = () => run(all.map((p) => [{ name: p.name, price: p.price, mrp: null }, { price: p.sale, mrp: p.price }]));
export const endSale = () => run(all.map((p) => [{ name: p.name, price: p.sale, mrp: p.price }, { price: p.price, mrp: null }]));

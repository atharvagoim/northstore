import { Counter, Product } from './models.js';

// The counter goes up atomically, so two products can never get the same code.
export async function nextProductCode() {
  const c = await Counter.findOneAndUpdate({ _id: 'product' }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' });
  return `NS-${1000 + c.seq}`;
}

// Gives a code to products saved before codes existed, oldest first.
export async function assignMissingCodes() {
  const missing = { code: { $exists: false } };
  for (const { _id } of await Product.find(missing).sort({ createdAt: 1, _id: 1 }).select('_id'))
    await Product.updateOne({ _id, ...missing }, { $set: { code: await nextProductCode() } }, { overwriteImmutable: true });
}

// Adds each line's product code when orders are read. Codes never change, so this covers old orders too.
export async function withCodes(orders) {
  await assignMissingCodes();
  const products = await Product.find({ _id: { $in: orders.flatMap((o) => o.items.map((i) => i.product)) } }).select('code');
  const codes = new Map(products.map((p) => [p.id, p.code]));
  return orders.map((o) => {
    const order = o.toObject();
    return { ...order, items: order.items.map((i) => ({ ...i, code: codes.get(String(i.product)) })) };
  });
}

// Accepts "NS-1001", "ns1001" or "1001". Matches the whole code, so 1001 never finds 10010.
export async function productIdsByCode(text) {
  const number = text.match(/^(?:NS-?)?(\d+)$/i)?.[1];
  return number ? Product.find({ code: `NS-${number}` }).distinct('_id') : [];
}

// For the shop search: "NS-1011", "ns1011" and "1011" find that product. A partly typed code
// ("ns-10") lists the codes that start with it, but only with the NS, so "10" alone does not.
export function codeQuery(text) {
  const [, prefix, number] = text.trim().match(/^(ns-?)?(\d+)$/i) || [];
  if (!number) return null;
  return prefix && number.length < 4 ? { code: new RegExp(`^NS-${number}`) } : { code: `NS-${number}` };
}

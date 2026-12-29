import { STATES, stateName } from '../src/states.js';

// Clothing: 5% when a piece sells for up to ₹2,500 before tax, otherwise 18% (from 22 September 2025).
const LIMIT = 250000, LOW = 5, HIGH = 18;
const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// Checks the pattern and the last character, which is a checksum, so typing mistakes are caught.
export function validGstin(gstin) {
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin || '')) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) { const n = CHARS.indexOf(gstin[i]) * (i % 2 ? 2 : 1); sum += Math.floor(n / 36) + (n % 36); }
  return CHARS[(36 - (sum % 36)) % 36] === gstin[14];
}

// Splits a whole number of paise in proportion to the weights. The parts always add up exactly.
export function share(amount, weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  let left = amount, weightLeft = total;
  return weights.map((w) => { const part = weightLeft ? Math.round((left * w) / weightLeft) : 0; left -= part; weightLeft -= w; return part; });
}

// Prices include tax, so the tax is worked out backwards from what was paid.
function taxOn(paid, rate, withinState) {
  let taxable = Math.round((paid * 100) / (100 + rate));
  if (withinState && (paid - taxable) % 2) taxable += 1; // CGST and SGST must be equal
  const tax = paid - taxable;
  return withinState ? { taxable, cgst: tax / 2, sgst: tax / 2, igst: 0 } : { taxable, cgst: 0, sgst: 0, igst: tax };
}

// The GST breakup of an order. Shipping is taxed like the most valuable item it was sent with.
export function gstBreakup(order, sellerGstin) {
  const state = stateName(order.customer.state);
  const withinState = Boolean(state) && STATES[state] === sellerGstin.slice(0, 2);
  const discounts = share(order.discount, order.items.map((l) => l.lineTotal));
  const lines = order.items.map((l, i) => {
    const paid = l.lineTotal - discounts[i];
    const rate = paid / l.qty / (1 + LOW / 100) <= LIMIT ? LOW : HIGH;
    return { hsn: l.hsn || null, rate, discount: discounts[i], paid, ...taxOn(paid, rate, withinState) };
  });
  const main = lines.reduce((a, b) => (b.paid > a.paid ? b : a));
  const shipping = order.shipping ? { hsn: main.hsn, rate: main.rate, paid: order.shipping, ...taxOn(order.shipping, main.rate, withinState) } : null;
  const every = [...lines, ...(shipping ? [shipping] : [])];
  const sum = (k) => every.reduce((n, l) => n + l[k], 0);
  return { withinState, placeOfSupply: state ? `${state} (${STATES[state]})` : order.customer.state,
    lines, shipping, taxable: sum('taxable'), cgst: sum('cgst'), sgst: sum('sgst'), igst: sum('igst') };
}

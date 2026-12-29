import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validGstin, gstBreakup, share } from '../server/gst.js';
import { financialYear } from '../server/invoices.js';
import { stateName } from '../src/states.js';
import { likelyHsn } from '../src/hsn.js';
import { products, moreProducts } from '../server/seed-data.js';
import { policy } from '../server/csp.js';

const SELLER = '27AAPFU0939F1ZV'; // a well-known example number, not this store's
const order = (state, items, extra = {}) => ({ customer: { state }, discount: 0, shipping: 0, items, ...extra });
const line = (price, qty = 1) => ({ hsn: '6109', price, qty, lineTotal: price * qty });

test('a GSTIN with a typing mistake is rejected', () => {
  assert.ok(validGstin(SELLER));
  for (const bad of ['27AAPFU0939F1ZW', '28AAPFU0939F1ZV', '27aapfu0939f1zv', '', null]) assert.ok(!validGstin(bad), String(bad));
});

test('GST is split out of the price exactly', () => {
  const home = gstBreakup(order('maharashtra', [line(105000)]), SELLER);
  assert.deepEqual([home.taxable, home.cgst, home.sgst, home.igst, home.lines[0].rate], [100000, 2500, 2500, 0, 5]);
  assert.equal(home.placeOfSupply, 'Maharashtra (27)');
  const away = gstBreakup(order('Karnataka', [line(354000)]), SELLER);
  assert.deepEqual([away.taxable, away.cgst, away.igst, away.lines[0].rate], [300000, 0, 54000, 18]);
  // The limit is per piece, before tax and after the discount.
  assert.equal(gstBreakup(order('Delhi', [line(262500, 3)]), SELLER).lines[0].rate, 5);
  assert.equal(gstBreakup(order('Delhi', [line(262600)]), SELLER).lines[0].rate, 18);
  assert.equal(gstBreakup(order('Delhi', [line(300000)], { discount: 50000 }), SELLER).lines[0].rate, 5);
});

test('taxes, discount and shipping always add up to what was paid', () => {
  for (const state of ['Maharashtra', 'Kerala']) for (let n = 1; n < 200; n++) {
    const items = [line(49900 + n * 37, 1 + (n % 4)), line(199900 + n * 911), line(100 + n)];
    const o = order(state, items, { discount: n * 53, shipping: n % 2 ? 7900 : 0 });
    const g = gstBreakup(o, SELLER);
    assert.equal(g.taxable + g.cgst + g.sgst + g.igst, items.reduce((s, l) => s + l.lineTotal, 0) - o.discount + o.shipping);
    assert.equal(g.cgst, g.sgst);
    assert.ok([g.taxable, g.cgst, g.igst].every(Number.isInteger));
  }
  assert.deepEqual(share(100, [1, 1, 1]).reduce((a, b) => a + b), 100);
});

test('financial years start on 1 April in India', () => {
  assert.equal(financialYear(new Date('2027-03-31T18:29:00Z')), '26-27');
  assert.equal(financialYear(new Date('2027-03-31T18:31:00Z')), '27-28');
});

test('states and HSN codes are recognised', () => {
  assert.deepEqual(['tamilnadu', 'Orissa', 'jammu & kashmir', 'Texas'].map(stateName), ['Tamil Nadu', 'Odisha', 'Jammu and Kashmir', null]);
  const code = (name) => likelyHsn([...products, ...moreProducts].find((p) => p.name === name));
  assert.deepEqual(['Classic Crew Tee', 'Pique Polo', 'Oxford Shirt', 'Crew Sweatshirt', 'Check Overshirt', 'Fleece Joggers', 'Slim Fit Jeans'].map(code), ['6109', '6105', '6205', '6110', '6205', '6103', '6203']);
});

test('Vercel sends the same content security policy as the server', () => {
  const { headers } = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url)));
  assert.equal(headers[0].headers.find((h) => h.key === 'Content-Security-Policy').value, policy);
});

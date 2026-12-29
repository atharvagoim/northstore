import { test } from 'node:test';
import assert from 'node:assert/strict';
import { search } from '../server/support/retrieve.js';
import { policies } from '../server/support/policies.js';

const docs = policies.map((p) => ({ title: p.title, text: `${p.title} ${p.title} ${p.keywords} ${p.text}` }));
test('questions find the right policy', () => {
  for (const [q, title] of [
    ['What is your return policy?', 'Returns'], ['can i get my money back', 'Refunds'], ['The shirt is too small, can I swap it?', 'Exchanges'],
    ['my hoodie arrived with a hole', 'Damaged, defective or wrong items'], ['How long does delivery take?', 'Delivery time'], ['how much is shipping', 'Shipping cost'],
    ['How do I cancel my order?', 'Cancelling an order'], ['do you accept cash', 'Payment'], ['where is my order', 'Tracking an order'],
  ]) assert.ok(search(docs, q, 4).some((d) => d.title === title), `${q} -> ${search(docs, q, 4).map((d) => d.title)}`);
  assert.equal(search(docs, 'xyzzy', 4).length, 0);
});

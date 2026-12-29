import { test } from 'node:test';
import assert from 'node:assert/strict';
import { correct } from '../server/spelling.js';
import { products, moreProducts } from '../server/seed-data.js';

const fix = (q) => correct(q, [...products, ...moreProducts])?.join(' ') ?? null;

test('common typing mistakes are corrected', () => {
  for (const [typed, want] of [['shrit', 'shirt'], ['shirts', 'shirt'], ['jaens', 'jeans'], ['jens', 'jeans'], ['hodie', 'hoodie'], ['chnios', 'chinos'],
    ['trousres', 'trousers'], ['corderoy', 'corduroy'], ['swaetshrit', 'sweatshirt'], ['linnen shrit', 'linen shirt'], ["men's jaens", 'jeans'], ['hood', 'hood']])
    assert.equal(fix(typed), want, typed);
});

test('words the shop does not sell are not turned into something else', () => {
  for (const q of ['jacket', 'shoes', 'laptop', 'dress', 'socks', 'xyzzy', 'tie', '.*', '']) assert.equal(fix(q), null, q);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimate } from '../src/delivery.js';

const iso = (d) => d.toISOString().slice(0, 10);

test('delivery zones are based on distance from Mumbai', () => {
  const days = { 400001: [1, 2], 421301: [1, 2], 411001: [2, 4], 403001: [2, 4], 380001: [3, 5], 560001: [3, 5],
    110001: [4, 6], 600001: [4, 6], 700001: [4, 6], 682001: [4, 6], 682555: [6, 9], 190001: [6, 9], 781001: [6, 9], 744101: [6, 9] };
  for (const [pin, want] of Object.entries(days)) assert.deepEqual(estimate(pin)?.days, want, pin);
});

test('invalid PIN codes have no estimate', () => {
  for (const pin of ['', '4000', '012345', '4000011', 'abcdef', '290001', '660001']) assert.equal(estimate(pin), null, pin);
});

test('dates skip Sundays and use the day in Mumbai', () => {
  const saturday = estimate('400001', new Date('2027-01-02T06:00:00Z'));
  assert.deepEqual([iso(saturday.from), iso(saturday.to)], ['2027-01-04', '2027-01-05']);
  // 20:00 UTC on Monday is already Tuesday in Mumbai
  assert.equal(iso(estimate('400001', new Date('2027-01-04T20:00:00Z')).from), '2027-01-06');
});

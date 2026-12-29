import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VIEWS, cropAt, automatic, positionOf, place, viewFor } from '../src/crop.js';

const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, `${m}: ${a} is not ${b}`);
const shapes = [3, 2.4, 1.5, 1, 0.6];

test('a crop keeps the banner shape and stays inside the picture', () => {
  for (const view of Object.keys(VIEWS)) for (const shape of shapes) for (const zoom of [0, 1, 2.5, 99]) for (const cx of [-1, 0.5, 2]) {
    const c = cropAt(view, shape, { cx, cy: cx, zoom });
    near((c.w * shape) / c.h, VIEWS[view].ratio, 'shape');
    assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= 1 + 1e-9 && c.y + c.h <= 1 + 1e-9);
    const again = cropAt(view, shape, positionOf(view, shape, c)); // opening a saved crop does not shift it
    for (const k of ['x', 'y', 'w', 'h']) near(again[k], c[k], k);
  }
});

test('a placed picture shows the crop and never leaves a gap', () => {
  for (const [width, height] of [[1200, 504], [1920, 680], [2560, 680], [390, 500], [800, 500]]) for (const shape of shapes) for (const zoom of [1, 3]) for (const cx of [0, 0.4, 1]) {
    const crop = cropAt(viewFor(width, height), shape, { cx, cy: 0.5, zoom });
    const p = place(crop, { width: shape * 100, height: 100 }, { width, height });
    near(p.width / p.height, shape, 'not stretched');
    assert.ok(p.left <= 1e-6 && p.top <= 1e-6 && p.left + p.width >= width - 1e-6 && p.top + p.height >= height - 1e-6);
  }
  const crop = { x: 0.25, y: 0.5, w: 0.5, h: 0.5 };
  assert.deepEqual(place(crop, { width: 960, height: 400 }, { width: 480, height: 200 }), { width: 960, height: 400, left: -240, top: -200 });
  near(automatic('wide', 4).x + automatic('wide', 4).w, 1, 'right side by default');
});

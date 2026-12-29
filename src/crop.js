// Crops are kept as fractions of the picture: { x, y, w, h }, each from 0 to 1. The picture itself is never changed.
export const VIEWS = { // the shape of the banner, and which part is shown when nothing has been chosen
  wide: { label: 'Computers', ratio: 2.4, side: 1 },
  phone: { label: 'Phones', ratio: 0.8, side: 0.72 },
};
export const MAX_ZOOM = 4;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// The largest area of the view's shape that fits in a picture whose width / height is `shape`.
const largest = (view, shape) => { const { ratio } = VIEWS[view]; return shape > ratio ? { w: ratio / shape, h: 1 } : { w: 1, h: shape / ratio }; };

export function cropAt(view, shape, { cx, cy, zoom }) {
  const z = clamp(zoom, 1, MAX_ZOOM), size = largest(view, shape), w = size.w / z, h = size.h / z;
  return { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w, h };
}
export function automatic(view, shape) {
  const { w } = largest(view, shape);
  return cropAt(view, shape, { cx: w / 2 + VIEWS[view].side * (1 - w), cy: 0.5, zoom: 1 });
}
export const positionOf = (view, shape, crop) => ({ cx: crop.x + crop.w / 2, cy: crop.y + crop.h / 2, zoom: largest(view, shape).w / crop.w });

export const viewFor = (width, height) => (width / height > 1.4 ? 'wide' : 'phone');

// Where to put the picture so the crop fills a box, whatever the box's shape. Never leaves a gap.
export function place(crop, picture, box) {
  const scale = Math.max(box.width / (crop.w * picture.width), box.height / (crop.h * picture.height));
  const width = picture.width * scale, height = picture.height * scale;
  return { width, height, left: clamp(box.width / 2 - (crop.x + crop.w / 2) * width, box.width - width, 0),
    top: clamp(box.height / 2 - (crop.y + crop.h / 2) * height, box.height - height, 0) };
}

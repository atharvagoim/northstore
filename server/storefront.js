import { z } from 'zod';
import { Setting } from './models.js';

// Used until the admin saves something else.
export const DEFAULTS = {
  topBar: { visible: true }, // the free shipping message above the header
  banner: { visible: true, images: ['/img/banner.svg'], crops: [], offer: 'Up to 30% off' },
  popup: { enabled: true, title: 'Welcome to Northstore', text: 'Create an account to check out, track your orders and review what you buy.' },
};

// A part of a picture, as fractions of its size. null means the automatic position.
const part = z.number().min(0).max(1);
const crop = z.object({ x: part, y: part, w: part.min(0.01), h: part.min(0.01) })
  .refine((c) => c.x + c.w <= 1.001 && c.y + c.h <= 1.001, 'The crop is outside the picture').nullable();

export const storefrontBody = z.object({
  topBar: z.object({ visible: z.boolean() }).optional(),
  banner: z.object({
    visible: z.boolean(),
    images: z.array(z.string().trim().max(500).regex(/^(https:\/\/|\/img\/)/, 'Use an https:// URL or /img/ path'))
      .min(1, 'Add at least one image, or hide the banner').max(8, 'Use at most 8 images'),
    crops: z.array(z.object({ src: z.string().max(500), wide: crop, phone: crop })).max(30).default([]),
    offer: z.string().trim().max(40, 'Use at most 40 characters').optional(), // shown while products are on sale
  }).transform((b) => ({ ...b, crops: b.crops.filter((c) => b.images.includes(c.src)) })), // forget removed pictures
  popup: z.object({
    enabled: z.boolean(),
    title: z.string().trim().min(2, 'Enter a heading').max(60),
    text: z.string().trim().max(200),
  }),
});

export async function getStorefront() {
  const saved = (await Setting.findById('storefront').lean())?.value;
  // Older settings had a single image, and text on the banner.
  const { image, title, text, showShipping, ...banner } = saved?.banner || {};
  return { topBar: { ...DEFAULTS.topBar, ...saved?.topBar }, banner: { ...DEFAULTS.banner, ...(image && { images: [image] }), ...banner }, popup: { ...DEFAULTS.popup, ...saved?.popup } };
}
export const saveStorefront = (value) => Setting.updateOne({ _id: 'storefront' }, { $set: { value } }, { upsert: true });

import { Router } from 'express';
import { z } from 'zod';
import { Product, Order, Review } from './models.js';
import { parse, fail, checkId } from './http.js';
import { requireUser } from './auth.js';
import { pageNumber, pageInfo } from './page.js';

const PER_PAGE = 10;

export const reviews = Router();

const body = z.object({
  rating: z.number('Choose a rating').int().min(1, 'Choose a rating').max(5),
  comment: z.string().trim().min(5, 'Write at least 5 characters').max(1000),
});
// Only customers who have received the product may review it.
const received = (user, product) => Order.exists({ user: user._id, 'items.product': product, status: 'delivered' });

reviews.get('/products/:id/reviews', async (req, res) => {
  const { page } = parse(z.object({ page: pageNumber }), req.query);
  const product = await Product.findOne({ _id: checkId(req.params.id), active: true });
  if (!product) fail(404, 'Product not found');
  const [list, [stats], mine, canReview] = await Promise.all([
    Review.find({ product: product._id }).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PER_PAGE).limit(PER_PAGE),
    Review.aggregate([{ $match: { product: product._id } }, { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } }]),
    req.user && Review.findOne({ product: product._id, user: req.user._id }),
    req.user && received(req.user, product._id),
  ]);
  res.json({
    // First name only: full names and emails are never public.
    reviews: list.map((r) => ({ id: r.id, name: r.name.split(' ')[0], rating: r.rating, comment: r.comment, createdAt: r.createdAt, sample: r.sample })),
    average: stats ? Math.round(stats.average * 10) / 10 : null, count: stats?.count || 0,
    mine: mine ? { rating: mine.rating, comment: mine.comment } : null, canReview: Boolean(canReview),
    ...pageInfo(page, PER_PAGE, stats?.count || 0),
  });
});

// One review per customer and product; posting again updates it.
reviews.post('/products/:id/reviews', requireUser, async (req, res) => {
  const data = parse(body, req.body);
  const product = await Product.findOne({ _id: checkId(req.params.id), active: true });
  if (!product) fail(404, 'Product not found');
  if (!(await received(req.user, product._id))) fail(403, 'You can review a product once it has been delivered to you');
  await Review.updateOne({ product: product._id, user: req.user._id }, { $set: { ...data, name: req.user.name, sample: false } }, { upsert: true });
  res.status(201).json({ ok: true });
});

reviews.delete('/products/:id/reviews', requireUser, async (req, res) => {
  await Review.deleteOne({ product: checkId(req.params.id), user: req.user._id });
  res.json({ ok: true });
});

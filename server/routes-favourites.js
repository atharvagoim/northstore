import { Router } from 'express';
import { z } from 'zod';
import { Product, User } from './models.js';
import { parse, fail, objectId, checkId } from './http.js';
import { requireUser } from './auth.js';

export const favourites = Router();
favourites.use(requireUser);

// Newest first. Deactivated products are left out, but come back if they are activated again.
async function list(userId) {
  const { favourites: ids = [] } = await User.findById(userId).select('favourites').lean();
  const active = new Set((await Product.find({ _id: { $in: ids }, active: true }).distinct('_id')).map(String));
  return ids.map(String).filter((id) => active.has(id)).reverse();
}

favourites.get('/', async (req, res) => res.json({ favourites: await list(req.user._id) }));

// Called after signing in: adds what was saved in this browser to the account.
favourites.post('/merge', async (req, res) => {
  const { ids } = parse(z.object({ ids: z.array(objectId).max(200) }), req.body);
  const real = new Set((await Product.find({ _id: { $in: ids } }).distinct('_id')).map(String));
  const add = ids.filter((id) => real.has(id)).reverse(); // the browser list is newest first
  if (add.length) await User.updateOne({ _id: req.user._id }, { $addToSet: { favourites: { $each: add } } });
  res.json({ favourites: await list(req.user._id) });
});

favourites.put('/:id', async (req, res) => {
  const product = await Product.findOne({ _id: checkId(req.params.id), active: true });
  if (!product) fail(404, 'Product not found');
  await User.updateOne({ _id: req.user._id }, { $addToSet: { favourites: product._id } });
  res.json({ ok: true });
});
favourites.delete('/:id', async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $pull: { favourites: checkId(req.params.id) } });
  res.json({ ok: true });
});

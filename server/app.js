import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { loadUser } from './auth.js';
import { shop } from './routes-shop.js';
import { admin } from './routes-admin.js';
import { support } from './support/routes.js';
import { favourites } from './routes-favourites.js';
import { cart } from './routes-cart.js';
import { reviews } from './routes-reviews.js';
import { webhook } from './webhook.js';
import { connect } from './db.js';
import { directives } from './csp.js';

export const app = express();
app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: { useDefaults: false, directives },
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }, // banks may open a window while paying
}));
app.use('/api/webhooks/razorpay', webhook); // needs the raw body, so it comes first
app.use(express.json({ limit: '50kb' }));
app.use(cookieParser());

// Only JSON may change data, which blocks cross-site HTML form posts.
app.use('/api', (req, res, next) =>
  ['GET', 'HEAD'].includes(req.method) || req.is('application/json') || req.headers['content-length'] === '0' || !req.headers['content-type']
    ? next() : res.status(415).json({ error: 'Send JSON' }));

app.use('/api', async (_req, _res, next) => { await connect(); next(); }, loadUser);
app.use('/api/admin', admin);
app.use('/api/support', support);
app.use('/api/favourites', favourites);
app.use('/api/cart', cart);
app.use('/api', reviews);
app.use('/api', shop);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

app.use((err, _req, res, _next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500 && status !== 502) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Something went wrong' : err.message, details: err.details });
});

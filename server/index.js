import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { app } from './app.js';
import { connect } from './db.js';
import { expireUnpaid } from './unpaid.js';

const dist = path.resolve(import.meta.dirname, '../dist');
app.use(express.static(dist));
app.use((req, res, next) => (req.method === 'GET' && !req.path.startsWith('/api') ? res.sendFile(path.join(dist, 'index.html'), (e) => e && next()) : next()));

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`Store running on http://localhost:${port}`));

// On Vercel nothing runs between requests, so the same check also runs when carts and orders are used.
setInterval(() => connect().then(() => expireUnpaid(), () => {}), 60e3).unref();

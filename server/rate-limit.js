import crypto from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { RateLimit } from './models.js';

// Counts requests in MongoDB, so the limit holds across every server and restart.
// Addresses are stored scrambled and removed when the time window ends.
class MongoStore {
  constructor(name) { this.name = name; this.prefix = name; }
  init({ windowMs }) { this.windowMs = windowMs; }
  id(key) { return `${this.name}:${crypto.createHmac('sha256', process.env.JWT_SECRET || '').update(key).digest('base64url')}`; }
  async increment(key, retry = true) {
    const now = new Date(), current = { $gt: ['$expiresAt', now] };
    try {
      const doc = await RateLimit.findOneAndUpdate({ _id: this.id(key) }, [{ $set: {
        hits: { $cond: [current, { $add: ['$hits', 1] }, 1] },
        expiresAt: { $cond: [current, '$expiresAt', new Date(now.getTime() + this.windowMs)] },
      } }], { upsert: true, returnDocument: 'after', updatePipeline: true });
      return { totalHits: doc.hits, resetTime: doc.expiresAt };
    } catch (e) {
      if (e.code === 11000 && retry) return this.increment(key, false); // two first requests at once
      throw e;
    }
  }
  async decrement(key) { await RateLimit.updateOne({ _id: this.id(key), hits: { $gt: 0 } }, { $inc: { hits: -1 } }); }
  async resetKey(key) { await RateLimit.deleteOne({ _id: this.id(key) }); }
}

export const limitRequests = (name, { minutes, limit, message, ...options }) => rateLimit({
  windowMs: minutes * 60e3, limit, standardHeaders: true, legacyHeaders: false, message: { error: message }, store: new MongoStore(name), ...options });

import express, { Router } from 'express';
import { connect } from './db.js';
import { validWebhook } from './payments.js';
import { recordPayment } from './record-payment.js';
import { recordRefund } from './refunds.js';

// Razorpay calls this server to server, so there is no session: the signature is the proof.
export const webhook = Router();
webhook.post('/', express.raw({ type: 'application/json', limit: '200kb' }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !validWebhook(req.body, req.get('x-razorpay-signature')))
    return res.status(400).json({ error: 'Invalid signature' });
  const { event, payload } = JSON.parse(req.body);
  if (event === 'order.paid') {
    await connect();
    await recordPayment(payload.order.entity.id, payload.payment.entity.id);
  }
  if (event === 'refund.processed' || event === 'refund.failed') {
    await connect();
    await recordRefund(payload.refund.entity);
  }
  res.json({ ok: true });
});

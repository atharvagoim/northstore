import crypto from 'node:crypto';
import { fail } from './http.js';

const keys = () => ({ id: process.env.RAZORPAY_KEY_ID, secret: process.env.RAZORPAY_KEY_SECRET });

// Sandbox only: live keys are refused.
export const paymentsEnabled = () => {
  const { id, secret } = keys();
  return Boolean(secret && id?.startsWith('rzp_test_'));
};

export async function createGatewayOrder(amount, receipt) {
  const { id, secret } = keys();
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}` },
    body: JSON.stringify({ amount, currency: 'INR', receipt }),
    signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  if (!res?.ok) fail(502, 'The payment gateway is unavailable. Please try again or choose cash on delivery.');
  return (await res.json()).id;
}

const matches = (secret, payload, signature) => {
  if (!secret || !signature) return false;
  const a = Buffer.from(crypto.createHmac('sha256', secret).update(payload).digest('hex'));
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

export const validSignature = (orderId, paymentId, signature) =>
  matches(keys().secret, `${orderId}|${paymentId}`, signature);
// Webhooks are signed over the raw request body with their own secret.
export const validWebhook = (rawBody, signature) =>
  matches(process.env.RAZORPAY_WEBHOOK_SECRET, rawBody, signature);

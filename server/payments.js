import crypto from 'node:crypto';
import { fail, HttpError } from './http.js';

const keys = () => ({ id: process.env.RAZORPAY_KEY_ID, secret: process.env.RAZORPAY_KEY_SECRET });

// Sandbox only: live keys are refused.
export const paymentsEnabled = () => {
  const { id, secret } = keys();
  return Boolean(secret && id?.startsWith('rzp_test_'));
};

async function razorpay(path, { body, headers, unavailable = 'Razorpay could not be reached. Please try again.' } = {}) {
  if (!paymentsEnabled()) fail(503, 'Razorpay is not set up');
  const { id, secret } = keys();
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { ...(body && { 'content-type': 'application/json' }), authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`, ...headers },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  const data = await res?.json().catch(() => null);
  if (res?.ok && data) return data;
  const error = new HttpError(502, unavailable);
  if (res && res.status >= 400 && res.status < 500) Object.assign(error, { refused: true, reason: data?.error?.description });
  throw error;
}

export const createGatewayOrder = async (amount, receipt) => (await razorpay('/orders', { body: { amount, currency: 'INR', receipt },
  unavailable: 'The payment gateway is unavailable. Please try again or choose cash on delivery.' })).id;
export const getGatewayOrder = (orderId) => razorpay(`/orders/${orderId}`);

// The payment that went through for an order, if there is one.
export async function gatewayPayment(orderId) {
  const { items } = await razorpay(`/orders/${orderId}/payments`);
  return items.find((p) => p.status === 'captured') || items.find((p) => p.status === 'authorized') || null;
}

export async function createRefund(paymentId, amount, key) {
  try { return await razorpay(`/payments/${paymentId}/refund`, { body: { amount }, headers: { 'X-Refund-Idempotency': key } }); }
  catch (e) { if (e.refused) e.message = `Razorpay did not accept the refund${e.reason ? `: ${e.reason}` : ''}`; throw e; }
}
export const getRefund = (paymentId, refundId) => razorpay(`/payments/${paymentId}/refunds/${refundId}`);
export async function fullyRefunded(paymentId) {
  const p = await razorpay(`/payments/${paymentId}`);
  return p.amount > 0 && p.amount_refunded >= p.amount;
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

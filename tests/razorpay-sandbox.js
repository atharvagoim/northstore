// Talks to Razorpay's real test mode with the keys in .env. No real money: live keys are refused.
// It creates one unpaid test order for ₹1, which stays in the test dashboard.
import 'dotenv/config';
import assert from 'node:assert/strict';
import { paymentsEnabled, createGatewayOrder, getGatewayOrder, gatewayPayment } from '../server/payments.js';

if (!paymentsEnabled()) { console.error('Add Razorpay test keys (rzp_test_…) to .env first.'); process.exit(1); }
const id = await createGatewayOrder(100, 'sandbox-check');
const order = await getGatewayOrder(id);
assert.deepEqual([order.amount, order.currency, order.status, order.receipt], [100, 'INR', 'created', 'sandbox-check']);
assert.equal(await gatewayPayment(id), null);
console.log(`Razorpay test mode works: created and read back order ${id}`);

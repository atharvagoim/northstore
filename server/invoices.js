import { Counter, Order, Product } from './models.js';
import { fail } from './http.js';
import { withCodes } from './product-code.js';
import { validGstin, gstBreakup } from './gst.js';
import { likelyHsn } from '../src/hsn.js';
import { inTransaction } from './db.js';

// GST is shown only with a valid GSTIN and an address: a seller without a GST registration must not charge GST.
let warned = false;
export function seller() {
  const { STORE_GSTIN, STORE_ADDRESS, STORE_LEGAL_NAME, SUPPORT_EMAIL } = process.env;
  const gstin = STORE_GSTIN?.trim().toUpperCase() || null;
  const registered = validGstin(gstin) && Boolean(STORE_ADDRESS);
  if (gstin && !registered && !warned) { warned = true; console.warn('STORE_GSTIN is not used: check the number and set STORE_ADDRESS as well'); }
  return { name: STORE_LEGAL_NAME || 'Northstore', address: STORE_ADDRESS || 'Mumbai, India', email: SUPPORT_EMAIL || null, gstin: registered ? gstin : null };
}

// Indian financial years run from April to March: 30 December 2026 is in 26-27.
export function financialYear(date) {
  const [year, month] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' }).format(date).split('-').map(Number);
  const start = month >= 4 ? year : year - 1;
  return [start, start + 1].map((y) => String(y).slice(-2)).join('-');
}

const counterId = (date) => `invoice:${financialYear(date)}`;
// Creates the year's counter outside the transaction, so two first invoices cannot clash.
export const prepareInvoices = (date = new Date()) =>
  Counter.updateOne({ _id: counterId(date) }, { $setOnInsert: { seq: 0 } }, { upsert: true }).catch((e) => { if (e.code !== 11000) throw e; });

// Numbers run without gaps: a number is only used up if the whole transaction succeeds.
// The details are stored, so later changes to the store or products never alter an issued invoice.
export async function issueInvoice(order, session, date = new Date()) {
  if (order.sample || order.invoice) return order;
  const { seq } = await Counter.findOneAndUpdate({ _id: counterId(date) }, { $inc: { seq: 1 } }, { returnDocument: 'after', session });
  const from = seller();
  const products = new Map((await Product.find({ _id: { $in: order.items.map((l) => l.product) } }).session(session)).map((p) => [p.id, p]));
  const plain = order.toObject();
  for (const l of plain.items) { const p = products.get(String(l.product)); l.hsn ||= p ? p.hsn || likelyHsn(p) : null; }
  const invoice = { number: `NS/${financialYear(date)}/${String(seq).padStart(5, '0')}`, date, seller: from, gst: from.gstin ? gstBreakup(plain, from.gstin) : null };
  return Order.findByIdAndUpdate(order._id, { $set: { invoice } }, { returnDocument: 'after', session });
}

// What the invoice page and the PDF show. Until an order is sent there is only an order summary.
export async function invoiceDetails(id, user) {
  let found = await Order.findOne({ _id: id, ...(user.role !== 'admin' && { user: user._id }) });
  if (!found) fail(404, 'Order not found');
  const sent = ['shipped', 'delivered'].includes(found.status);
  if (sent && !found.sample && !found.invoice) { // sent before invoice numbers existed
    await prepareInvoices();
    found = await inTransaction(async (session) => issueInvoice(await Order.findById(id).session(session), session));
  }
  const [order] = await withCodes([found]);
  const { invoice } = order;
  return {
    order, title: invoice?.gst ? 'Tax invoice' : sent ? 'Invoice' : 'Order summary',
    number: invoice?.number || order.orderNo, date: invoice?.date || order.createdAt, issued: Boolean(invoice),
    seller: invoice?.seller || seller(), gst: invoice?.gst || null,
  };
}

import { escapeRegex } from './http.js';
import { productIdsByCode } from './product-code.js';

// "+91 98765 43210", "098765 43210" and "98765" all become the digits as stored.
function phoneDigits(text) {
  if (!/^\+?[\d\s()-]+$/.test(text)) return null;
  const d = text.replace(/\D/g, '');
  const local = text.startsWith('+') || d.length === 12 ? d.replace(/^91/, '') : d.length === 11 ? d.replace(/^0/, '') : d;
  return local.length >= 5 ? local : null; // shorter numbers are more likely a product code
}

// Matches a whole product code, or part of an order number, customer name or phone.
export async function orderSearch(text) {
  const part = new RegExp(escapeRegex(text), 'i');
  const phone = phoneDigits(text);
  return { $or: [
    { 'items.product': { $in: await productIdsByCode(text) } },
    { orderNo: part },
    { 'customer.name': part },
    ...(phone ? [{ 'customer.phone': new RegExp(phone) }] : []),
  ] };
}

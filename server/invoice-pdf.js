import PDFDocument from 'pdfkit';
import { fileURLToPath } from 'node:url';

const asset = (name) => fileURLToPath(new URL(`./assets/${name}`, import.meta.url));
const rupees = (paise) => `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const INK = '#222222', MUTED = '#6a6a6a', LINE = '#e5e5e5', GREEN = '#137a3f', RED = '#b3261e', AMBER = '#8a5a00';
const PAID = { paid: ['Paid', GREEN, '#e3f1ea'], pending: ['Payment due', AMBER, '#fdf1d8'], refund_due: ['Refund due', RED, '#fbe5e5'], refund_processing: ['Refund on its way', AMBER, '#fdf1d8'], refunded: ['Refunded', MUTED, '#f1f1f1'] };
const LEFT = 48, RIGHT = 547, WIDTH = RIGHT - LEFT, BOTTOM = 780; // A4 is 595 x 842 points
const COLUMNS = [['Item', LEFT + 10, 235, 'left'], ['Size', 298, 45, 'left'], ['Qty', 343, 40, 'right'], ['Price', 388, 70, 'right'], ['Amount', 462, 75, 'right']];

// Returns the finished file as a Buffer, so a problem becomes an error message and never half a file.
export function invoicePdf({ order: o, title, number, date, seller, gst }) {
  const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: `${title} ${number}`, Author: seller.name } });
  const chunks = [];
  const done = new Promise((resolve, reject) => { doc.on('data', (c) => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });
  doc.registerFont('regular', asset('regular.ttf')).registerFont('bold', asset('bold.ttf'));
  const text = (value, x, y, { font = 'regular', size = 9.5, color = INK, ...options } = {}) => doc.font(font).fontSize(size).fillColor(color).text(value, x, y, options);
  const tall = (value, width, font = 'regular', size = 9.5) => doc.font(font).fontSize(size).heightOfString(value, { width });

  // Black band with the logo, like the top of the site.
  doc.rect(0, 0, 595, 92).fill('#000000').image(asset('logo.png'), LEFT, 28, { width: 140 });
  text(title.toUpperCase(), 300, 26, { font: 'bold', size: 17, color: '#ffffff', width: RIGHT - 300, align: 'right' });
  text(number, 300, 52, { color: '#cfcfcf', width: RIGHT - 300, align: 'right' });

  const cancelled = o.status === 'cancelled', c = o.customer;
  const [state, color, tint] = cancelled && o.paymentStatus === 'pending' ? ['Nothing to pay', MUTED, '#f1f1f1'] : PAID[o.paymentStatus];
  const facts = [
    ['Billed to', [c.name, c.address, `${c.city}, ${c.state} ${c.pincode}`, c.phone, c.email]],
    ['Sold by', [seller.name, seller.address, seller.email, seller.gstin && `GSTIN: ${seller.gstin}`]],
    ['Order', [o.orderNo, new Date(date).toLocaleDateString('en-IN', { dateStyle: 'long', timeZone: 'Asia/Kolkata' }), o.paymentMethod === 'cod' ? 'Cash on delivery' : 'Online payment', gst && `Place of supply: ${gst.placeOfSupply}`]],
  ];
  let y = 0;
  facts.forEach(([title, lines], i) => {
    const x = LEFT + i * 171;
    text(title, x, 116, { size: 8.5, color: MUTED, width: 157 });
    lines.filter(Boolean).forEach((line, n) => text(String(line), x, n ? doc.y : 131, { font: n ? 'regular' : 'bold', width: 157 }));
    if (i === 2) { doc.rect(x, doc.y + 6, 92, 19).fill(tint); text(state, x, doc.y + 9, { font: 'bold', size: 8.5, color, width: 92, align: 'center' }); }
    y = Math.max(y, doc.y);
  });
  y += 20;
  for (const note of [o.sample && 'Sample invoice. This is not a real sale.', cancelled && 'This order was cancelled.'].filter(Boolean)) {
    doc.rect(LEFT, y, WIDTH, 24).fill('#fbe5e5'); text(note, LEFT + 10, y + 5, { font: 'bold', color: RED, width: WIDTH - 20 }); y += 32;
  }

  const head = () => {
    doc.rect(LEFT, y, WIDTH, 25).fill('#f1f1f1');
    for (const [name, x, width, align] of COLUMNS) text(name, x, y + 6, { font: 'bold', size: 8.5, width, align });
    y += 25;
  };
  const room = (height, repeat) => { if (y + height > BOTTOM) { doc.addPage(); y = 48; if (repeat) head(); } };
  head();
  for (const l of o.items) {
    const name = tall(l.name, 235, 'bold'), height = name + (l.code ? 13 : 0) + 18;
    room(height, true);
    const cells = [l.name, l.size, String(l.qty), rupees(l.price), rupees(l.lineTotal)];
    COLUMNS.forEach(([, x, width, align], i) => text(cells[i], x, y + 9, { font: i ? 'regular' : 'bold', width, align }));
    if (l.code) text(l.code, LEFT + 10, y + 9 + name, { size: 8, color: MUTED, width: 235 });
    y += height;
    doc.moveTo(LEFT, y).lineTo(RIGHT, y).lineWidth(0.7).strokeColor(LINE).stroke();
  }

  // GST on every line, worked out from the tax-inclusive prices above.
  const taxTable = () => {
    const kinds = gst.withinState ? [['CGST', 'cgst'], ['SGST', 'sgst']] : [['IGST', 'igst']];
    const columns = [['Tax details', LEFT + 10, 165, 'left'], ['HSN', 228, 45, 'left'], ['GST', 273, 32, 'right'], ['Taxable value', 310, 75, 'right'],
      ...kinds.map(([name], i) => [name, 390 + i * 50, 48, 'right']), ['Total', 482, 55, 'right']];
    const amount = (p) => (p / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const line = (cells, font = 'regular') => columns.forEach(([, x, width, align], i) => text(cells[i], x, y + 6, { font, size: 8, width, align, lineBreak: false, ellipsis: true, height: 11 }));
    const top = () => { doc.rect(LEFT, y, WIDTH, 23).fill('#f1f1f1'); line(columns.map(([name]) => name), 'bold'); y += 23; };
    y += 56;
    if (y + 80 > BOTTOM) { doc.addPage(); y = 48; }
    top();
    const rows = [...gst.lines.map((l, i) => [`${o.items[i].name} (${o.items[i].size}) × ${o.items[i].qty}`, l]), ...(gst.shipping ? [['Shipping', gst.shipping]] : [])];
    for (const [name, l] of rows) {
      if (y + 21 > BOTTOM) { doc.addPage(); y = 48; top(); }
      line([name, l.hsn || '-', `${l.rate}%`, amount(l.taxable), ...kinds.map(([, k]) => amount(l[k])), amount(l.paid)]);
      y += 21; doc.moveTo(LEFT, y).lineTo(RIGHT, y).lineWidth(0.7).strokeColor(LINE).stroke();
    }
    if (y + 50 > BOTTOM) { doc.addPage(); y = 48; }
    line(['Total', '', '', amount(gst.taxable), ...kinds.map(([, k]) => amount(gst[k])), amount(o.total)], 'bold');
    text('Amounts are in rupees after discount. Tax is not payable on reverse charge.', LEFT, y + 28, { size: 8.5, color: MUTED, width: WIDTH });
  };

  room(150);
  y += 14;
  const row = (name, value, tone = INK) => { text(name, 330, y, { color: MUTED, width: 130 }); text(value, 437, y, { color: tone, width: 100, align: 'right' }); y += 19; };
  row('Subtotal', rupees(o.subtotal));
  if (o.discount > 0) row(`Discount${o.couponCode ? ` (${o.couponCode})` : ''}`, `−${rupees(o.discount)}`, GREEN);
  row('Shipping', o.shipping ? rupees(o.shipping) : 'Free', o.shipping ? INK : GREEN);
  doc.rect(320, y + 4, RIGHT - 320, 32).fill('#000000');
  text('Total', 330, y + 12, { font: 'bold', size: 11, color: '#ffffff', width: 100 });
  text(rupees(o.total), 417, y + 12, { font: 'bold', size: 11, color: '#ffffff', width: 120, align: 'right' });
  if (gst) taxTable();
  else text('Prices include all taxes. Thank you for shopping with us.', LEFT, y + 13, { size: 8.5, color: MUTED, width: 260 });
  doc.end();
  return done;
}

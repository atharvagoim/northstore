import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

let mongo, server, base, admin, alice, bob, products, Product, Coupon;
const gateway = { payments: [], refund: 'processed', refunds: [], down: false, answer(path, opts) {
  if (this.down) return new Response('', { status: 503 });
  if (path === '/orders') return Response.json({ id: `order_${crypto.randomUUID()}` });
  if (path.endsWith('/payments')) return Response.json({ items: this.payments });
  if (path.endsWith('/refund')) { this.refunds.push([opts.headers['X-Refund-Idempotency'], JSON.parse(opts.body).amount]); return Response.json({ id: `rfnd_${this.refunds.length}`, status: this.refund }); }
  if (path.includes('/refunds/')) return Response.json({ id: path.split('/').at(-1), status: this.refund });
  return Response.json({ amount: 1, amount_refunded: 0 });
} };
const password = crypto.randomBytes(12).toString('hex');

const client = () => {
  let cookie = '';
  return async (path, method = 'GET', body) => {
    const res = await fetch(base + path, { method, headers: { ...(body && { 'content-type': 'application/json' }), ...(cookie && { cookie }) }, body: body && JSON.stringify(body) });
    cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    return { status: res.status, body: await res.json() };
  };
};
const customer = { name: 'Test Buyer', email: 'buyer@example.com', phone: '9000000000', address: '12 Sample Street', city: 'Mumbai', state: 'Maharashtra', pincode: '400001' };
const order = (items, extra = {}) => ({ items, customer, paymentMethod: 'cod', idempotencyKey: crypto.randomUUID(), ...extra });
const byName = (n) => products.find((p) => p.name === n);
const item = (n, qty = 1, size = byName(n).category === 'Tops' ? 'M' : '32') => ({ productId: byName(n).id, size, qty });
const stock = async (n, size) => (await Product.findById(byName(n).id)).sizes.find((v) => v.size === (size || item(n).size)).stock;

before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  Object.assign(process.env, { MONGODB_URI: mongo.getUri('test'), JWT_SECRET: crypto.randomBytes(32).toString('hex'), RAZORPAY_KEY_ID: 'rzp_test_unit', RAZORPAY_KEY_SECRET: 'unit-secret', RAZORPAY_WEBHOOK_SECRET: 'hook-secret' });
  // Stand in for Razorpay; everything else is real. `npm run test:razorpay` checks the real sandbox.
  const realFetch = globalThis.fetch;
  globalThis.fetch = (url, opts) => String(url).startsWith('https://api.razorpay.com/')
    ? Promise.resolve(gateway.answer(String(url).split('/v1')[1], opts)) : realFetch(url, opts);
  const { app } = await import('../server/app.js');
  ({ Product, Coupon } = await import('../server/models.js'));
  await (await import('../server/db.js')).connect();
  await mongoose.syncIndexes();
  await (await import('../server/seed-data.js')).seed({ adminEmail: 'admin@example.com', adminPassword: password });
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
  [admin, alice, bob] = [client(), client(), client()];
  await admin('/auth/login', 'POST', { email: 'admin@example.com', password });
  for (const [c, name] of [[alice, 'alice'], [bob, 'bob']]) await c('/auth/register', 'POST', { name, email: `${name}@example.com`, password, role: 'admin' });
  products = (await alice('/products')).body.products;
});
after(async () => { server.close(); await mongoose.disconnect(); await mongo.stop(); });

test('search and category filter', async () => {
  assert.equal((await alice('/products?q=hoodie')).body.products.length, 1);
  assert.ok((await alice('/products?category=Bottoms')).body.products.every((p) => p.category === 'Bottoms'));
  const shirts = (await alice('/products?q=shirt')).body.products.map((p) => /shirt/i.test(p.name));
  assert.ok(shirts.includes(false) && shirts.lastIndexOf(true) < shirts.indexOf(false)); // name matches come first
  const typo = (await alice('/products?q=shrit')).body;
  assert.equal(typo.corrected, 'shirt');
  assert.ok(typo.products.length > 1 && /shirt/i.test(typo.products[0].name));
  assert.equal((await alice('/products?q=shirt')).body.corrected, null);
  assert.equal((await alice('/products?q=jaens&category=Tops')).body.products.length, 0); // filters still apply
  assert.equal((await alice('/products?q=.*')).body.products.length, 0); // not treated as a regex
});

test('totals are computed by the server and ignore client prices', async () => {
  const r = await alice('/cart/quote', 'POST', { items: [{ ...item('Classic Crew Tee', 3), price: 1 }], total: 1 });
  assert.deepEqual([r.body.subtotal, r.body.shipping, r.body.total], [149700, 0, 149700]);
  const small = await alice('/cart/quote', 'POST', { items: [item('Classic Crew Tee')] });
  assert.equal(small.body.total, 49900 + 7900);
});

test('bad quantities and product IDs are rejected', async () => {
  for (const qty of [0, -1, 1.5, 999, '2'])
    assert.equal((await alice('/cart/quote', 'POST', { items: [item('Slim Fit Jeans', qty)] })).status, 400, `qty ${qty}`);
  for (const productId of ['nope', 'a'.repeat(24), { $ne: null }])
    assert.equal((await alice('/cart/quote', 'POST', { items: [{ productId, size: 'M', qty: 1 }] })).status, 400);
  const split = await alice('/cart/quote', 'POST', { items: [item('Slim Fit Jeans', 10), item('Slim Fit Jeans', 10)] });
  assert.equal(split.status, 400);
});

test('discount codes are validated on the server', async () => {
  const ok = await alice('/cart/quote', 'POST', { items: [item('Slim Fit Jeans', 2)], couponCode: 'welcome10' });
  assert.equal(ok.body.discount, 30000); // 10% capped at ₹300
  const min = await alice('/cart/quote', 'POST', { items: [item('Classic Crew Tee')], couponCode: 'FLAT200' });
  assert.equal(min.body.discount, 0);
  assert.match(min.body.couponError, /at least/);
  assert.equal((await alice('/orders', 'POST', order([item('Classic Crew Tee')], { couponCode: 'FAKE' }))).status, 400);
});

test('checkout validates details and needs sign-in', async () => {
  assert.equal((await client()('/orders', 'POST', order([item('Slim Fit Jeans')]))).status, 401);
  const bad = await alice('/orders', 'POST', order([item('Slim Fit Jeans')], { customer: { ...customer, phone: '123', pincode: 'x' } }));
  assert.equal(bad.status, 400);
  assert.ok(bad.body.details['customer.phone'] && bad.body.details['customer.pincode']);
});

test('order stores line items, reduces stock once, and is private', async () => {
  const before = await stock('Slim Fit Jeans');
  const body = order([item('Slim Fit Jeans', 2)]);
  const first = await alice('/orders', 'POST', body);
  const retry = await alice('/orders', 'POST', body);
  assert.equal(first.status, 201);
  assert.equal(retry.body.order._id, first.body.order._id);
  assert.equal(first.body.order.items[0].lineTotal, 359800);
  assert.equal(await stock('Slim Fit Jeans'), before - 2);
  const { code } = await Product.findById(byName('Slim Fit Jeans').id);
  assert.match(code, /^NS-\d+$/);
  const id = first.body.order._id;
  assert.equal((await alice(`/orders/${id}`)).body.order.items[0].code, code);
  assert.equal((await admin('/admin/orders')).body.orders.find((o) => o._id === id).items[0].code, code);
  assert.equal((await bob(`/orders/${first.body.order._id}`)).status, 404);
  assert.equal((await bob(`/orders/${first.body.order._id}/cancel`, 'POST', {})).status, 404);
  const search = async (q) => (await admin(`/admin/orders?${q}`)).body.orders;
  for (const text of [code, code.toLowerCase().replace('-', ''), code.slice(3)]) {
    const found = await search(`q=${text}`);
    assert.ok(found.some((o) => o._id === id), text);
    assert.ok(found.every((o) => o.items.some((i) => i.code === code)), text);
  }
  assert.ok((await search(`q=${code}&section=new`)).some((o) => o._id === id));
  assert.ok(!(await search(`q=${code}&section=shipped`)).some((o) => o._id === id));
  for (const text of [code.slice(0, -1), 'NS-999999', '.*']) assert.equal((await search(`q=${text}`)).length, 0, text);
  const [a, b] = await Promise.all([1, 2].map(() => alice(`/orders/${first.body.order._id}/cancel`, 'POST', {})));
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  assert.equal(await stock('Slim Fit Jeans'), before); // restored exactly once
});

test('admin can search orders by number, customer name and phone', async () => {
  const body = order([item('Fleece Joggers')]);
  body.customer = { ...customer, name: 'Meera Sample', phone: '9123456780' };
  const { _id, orderNo } = (await alice('/orders', 'POST', body)).body.order;
  const ids = async (q) => (await admin(`/admin/orders?q=${encodeURIComponent(q)}`)).body.orders.map((o) => o._id);
  for (const q of [orderNo, orderNo.toLowerCase(), 'meera', 'Sample', '9123456780', '+91 91234 56780', '919123456780', '09123456780', '56780'])
    assert.deepEqual(await ids(q), [_id], q);
  for (const q of ['Meera X', '9999999999', '.*']) assert.deepEqual(await ids(q), [], q);
  assert.equal((await alice('/admin/orders?q=meera')).status, 403);
});

test('support chat answers from policies and live products', async () => {
  const ask = (content, extra) => bob('/support/chat', 'POST', { messages: [{ role: 'user', content }], ...extra });
  assert.equal((await alice('/config')).body.support, false);
  assert.equal((await ask('hi')).status, 503);
  process.env.GROQ_API_KEY = 'groq-unit';
  const stubbed = globalThis.fetch;
  let sent, status = 200;
  globalThis.fetch = (url, opts) => {
    if (!String(url).startsWith('https://api.groq.com/')) return stubbed(url, opts);
    sent = JSON.parse(opts.body);
    return Promise.resolve(Response.json({ choices: [{ message: { content: 'Try the **Pique Polo**.' } }] }, { status }));
  };
  try {
    const r = await ask('Can I return a polo? I live in 400001');
    assert.deepEqual([r.status, r.body.reply], [200, 'Try the Pique Polo.']);
    assert.deepEqual(r.body.products, [{ id: byName('Pique Polo').id, name: 'Pique Polo' }]);
    const system = sent.messages[0].content;
    for (const text of ['within 7 days of delivery', 'Pique Polo (Tops, ₹899): Breathable', 'Delivery to PIN code 400001']) assert.ok(system.includes(text), text);
    assert.ok(!JSON.stringify(r.body).includes('groq-unit'));
    await ask('is this in stock?', { productId: byName('Cargo Pants').id });
    assert.match(sent.messages[0].content, /viewing: Cargo Pants[\s\S]*Sizes sold out: 30/);
    for (const messages of [[], [{ role: 'system', content: 'x' }], [{ role: 'assistant', content: 'x' }], [{ role: 'user', content: 'x'.repeat(501) }]])
      assert.equal((await bob('/support/chat', 'POST', { messages })).status, 400);
    status = 429; assert.equal((await ask('hi')).status, 503);
    status = 500; assert.equal((await ask('hi')).status, 502);
  } finally { globalThis.fetch = stubbed; delete process.env.GROQ_API_KEY; }
});

test('returns policies are public', async () => {
  const r = await client()('/policies');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.policies.slice(0, 3).map((p) => p.title), ['Returns', 'Exchanges', 'Refunds']);
  assert.ok(r.body.policies.every((p) => p.text && !p.keywords));
});

test('only customers who received a product can review it', async () => {
  const path = `/products/${byName('Cotton Shorts').id}/reviews`;
  const review = { rating: 4, comment: 'Light and comfortable.' };
  assert.equal((await client()(path, 'POST', review)).status, 401);
  assert.equal((await alice(path, 'POST', review)).status, 403);
  const { _id } = (await alice('/orders', 'POST', order([item('Cotton Shorts')]))).body.order;
  assert.equal((await alice(path, 'POST', review)).status, 403); // ordered but not delivered
  for (const status of ['confirmed', 'shipped', 'delivered']) await admin(`/admin/orders/${_id}`, 'PATCH', { status });
  assert.equal((await alice(path)).body.canReview, true);
  for (const bad of [{ rating: 6 }, { rating: 0 }, { rating: 4.5 }, { comment: '' }]) assert.equal((await alice(path, 'POST', { ...review, ...bad })).status, 400);
  assert.equal((await alice(path, 'POST', review)).status, 201);
  await alice(path, 'POST', { ...review, rating: 2 }); // updates, does not duplicate
  const seen = (await bob(path)).body;
  assert.deepEqual([seen.count, seen.average, seen.mine, seen.canReview, seen.reviews[0].sample], [1, 2, null, false, false]);
  assert.ok(!JSON.stringify(seen).includes('@'));
  await bob(path, 'DELETE');
  assert.equal((await bob(path)).body.count, 1); // cannot delete someone else's
  const [{ _id: reviewId }] = (await admin('/admin/reviews')).body.reviews;
  assert.equal((await bob(`/admin/reviews/${reviewId}`, 'DELETE')).status, 403);
  assert.equal((await admin(`/admin/reviews/${reviewId}`, 'DELETE')).status, 200);
  assert.equal((await bob(path)).body.count, 0);
});

test('sample customers and reviews can be added, repeated and removed', async () => {
  const { seedSamples, removeSamples } = await import('../server/sample-data.js');
  const path = `/products/${byName('Classic Crew Tee').id}/reviews`;
  await seedSamples(password);
  const [email] = await seedSamples(password);
  const r = (await bob(path)).body;
  assert.equal(r.count, 3);
  const { Order } = await import('../server/models.js');
  const orders = await Order.find({ sample: true });
  assert.equal(new Set(orders.map((o) => o.orderNo)).size, orders.length);
  for (const status of ['placed', 'confirmed', 'shipped', 'delivered', 'cancelled']) assert.ok(orders.some((o) => o.status === status), status);
  for (const o of orders) assert.equal(o.total, o.items.reduce((n, i) => n + i.price * i.qty, 0) - o.discount + o.shipping);
  const open = orders.find((o) => o.status === 'placed' && o.items.some((i) => i.name === 'Cotton Shorts'));
  const size = open.items.find((i) => i.name === 'Cotton Shorts').size, had = await stock('Cotton Shorts', size);
  assert.equal((await admin(`/admin/orders/${open.id}`, 'PATCH', { status: 'cancelled' })).status, 200);
  assert.equal(await stock('Cotton Shorts', size), had); // sample orders never held stock
  assert.ok(r.reviews.every((x) => x.sample));
  assert.equal((await client()('/auth/login', 'POST', { email, password })).body.user.role, 'customer');
  await seedSamples(); // no password given: the old one keeps working
  assert.equal((await client()('/auth/login', 'POST', { email, password })).status, 200);
  await removeSamples();
  assert.equal(await Order.countDocuments({ sample: true }), 0);
  assert.equal((await bob(path)).body.count, 0);
  assert.equal((await client()('/auth/login', 'POST', { email, password })).status, 401);
});

test('an original price is shown but never charged', async () => {
  const { id, price } = byName('Everyday Chinos');
  const path = `/admin/products/${id}`;
  assert.equal((await alice(`/products/${id}`)).body.product.mrp, null);
  assert.equal((await admin(path, 'PATCH', { mrp: price })).status, 400); // must be higher than the price
  assert.equal((await admin(path, 'PATCH', { mrp: 199900 })).status, 200);
  assert.equal((await admin(path, 'PATCH', { price: 199900 })).body.details.mrp !== undefined, true); // price cannot pass it either
  const p = (await alice(`/products/${id}`)).body.product;
  assert.deepEqual([p.price, p.mrp], [price, 199900]);
  assert.equal((await alice('/cart/quote', 'POST', { items: [item('Everyday Chinos')] })).body.subtotal, price);
  assert.equal((await admin(path, 'PATCH', { mrp: null })).body.product.mrp, null);
});

test('product pages recommend similar products that can be bought', async () => {
  const shirt = byName('Oxford Shirt');
  const get = async () => (await alice(`/products/${shirt.id}`)).body.recommended;
  const first = await get();
  assert.equal(first.length, 4);
  assert.ok(first.every((p) => p.category === 'Tops' && p.inStock && p.id !== shirt.id));
  const gaps = first.map((p) => Math.abs(p.price - shirt.price));
  assert.deepEqual(gaps, [...gaps].sort((a, b) => a - b)); // closest in price first
  const [a, b] = first;
  const { sizes } = await Product.findById(b.id).lean();
  await Product.updateOne({ _id: a.id }, { active: false });
  await Product.updateOne({ _id: b.id }, { $set: { 'sizes.$[].stock': 0 } });
  const names = (await get()).map((p) => p.name);
  assert.deepEqual([names.length, names.includes(a.name), names.includes(b.name)], [4, false, false]);
  await Product.updateOne({ _id: a.id }, { active: true });
  await Product.updateOne({ _id: b.id }, { sizes });
});

test('on sale filter', async () => {
  const get = async (q) => (await alice(`/products?${q}`)).body;
  const names = async (q) => (await get(q)).products.map((p) => p.name).sort();
  assert.deepEqual([(await get('')).hasSale, await names('sale=1')], [false, []]);
  const ids = ['Pique Polo', 'Cargo Pants'].map((n) => byName(n).id);
  for (const id of ids) await admin(`/admin/products/${id}`, 'PATCH', { mrp: 299900 });
  assert.equal((await get('')).hasSale, true);
  assert.equal((await alice('/config')).body.hasSale, true);
  assert.deepEqual(await names('sale=1'), ['Cargo Pants', 'Pique Polo']);
  assert.deepEqual(await names('sale=1&category=Tops'), ['Pique Polo']);
  assert.deepEqual(await names('sale=1&q=cargo'), ['Cargo Pants']);
  for (const id of ids) await admin(`/admin/products/${id}`, 'PATCH', { mrp: null });
});

test('invoices are visible to the buyer and admins only', async () => {
  const o = (await alice('/orders', 'POST', order([item('Fleece Joggers', 2)]))).body.order;
  const path = `/orders/${o._id}/invoice`;
  assert.equal((await client()(path)).status, 401);
  assert.equal((await bob(path)).status, 404);
  for (const who of [alice, admin]) {
    const { status, body } = await who(path);
    assert.deepEqual([status, body.title, body.number, body.order.total], [200, 'Order summary', o.orderNo, o.total]);
    assert.match(body.order.items[0].code, /^NS-\d+$/);
  }
  assert.equal((await fetch(`${base}${path}.pdf`)).status, 401);
  assert.equal((await bob(`${path}.pdf`)).status, 404);
});

test('an invoice PDF is a complete file, also with many items, Hindi text and a cancelled order', async () => {
  const { invoicePdf } = await import('../server/invoice-pdf.js');
  const line = { name: 'Extra Long Heavyweight Pocket Tee With A Name That Wraps Onto Two Lines', code: 'NS-1001', size: 'XL', qty: 10, price: 149950, lineTotal: 1499500 };
  const o = { orderNo: 'NS-1', status: 'placed', paymentStatus: 'paid', paymentMethod: 'cod', createdAt: new Date(), items: [line], subtotal: 1499500, discount: 0, shipping: 0, total: 1499500,
    customer: { name: 'आरव शर्मा', address: '12 गली', city: 'Mumbai', state: 'Maharashtra', pincode: '400001', phone: '9000000000', email: 'a@example.com' } };
  const make = (extra) => invoicePdf({ order: { ...o, ...extra }, title: 'Invoice', number: 'NS/26-27/00001', date: new Date(), gst: null, seller: { name: 'Northstore', address: 'Mumbai' } });
  const pages = (pdf) => { assert.equal(pdf.subarray(0, 5).toString(), '%PDF-'); assert.match(pdf.subarray(-10).toString(), /%%EOF/); return pdf.toString('latin1').match(/\/Type \/Page\b/g).length; };
  assert.equal(pages(await make({})), 1);
  assert.equal(pages(await make({ status: 'cancelled', paymentStatus: 'pending', discount: 100, couponCode: 'WELCOME10', shipping: 7900 })), 1);
  assert.ok(pages(await make({ items: Array(30).fill(line) })) >= 2);
});

test('admin can edit the banner and popup', async () => {
  const { banner, popup } = (await alice('/config')).body;
  assert.deepEqual([banner.visible, banner.images, popup.enabled], [true, ['/img/banner.svg'], true]);
  const next = { banner: { ...banner, images: ['https://ik.imagekit.io/demo/b.jpg', '/img/banner.svg'] }, popup: { ...popup, enabled: false } };
  assert.equal((await client()('/admin/storefront', 'PUT', next)).status, 401);
  assert.equal((await alice('/admin/storefront', 'PUT', next)).status, 403);
  const bad = await admin('/admin/storefront', 'PUT', { ...next, banner: { ...next.banner, images: ['/img/banner.svg', 'javascript:alert(1)'] } });
  assert.deepEqual([bad.status, Boolean(bad.body.details['banner.images.1'])], [400, true]);
  for (const images of [[], Array(9).fill('/img/banner.svg')]) assert.equal((await admin('/admin/storefront', 'PUT', { ...next, banner: { ...next.banner, images } })).status, 400);
  assert.equal((await admin('/admin/storefront', 'PUT', next)).status, 200);
  const now = (await alice('/config')).body;
  assert.deepEqual([now.banner, now.popup], [next.banner, next.popup]);
  const offer = async (text) => (await admin('/admin/storefront', 'PUT', { popup, banner: { ...banner, offer: text } })).status;
  assert.equal(await offer('x'.repeat(41)), 400);
  for (const text of ['Up to 50% off', '']) { assert.equal(await offer(text), 200); assert.equal((await alice('/config')).body.banner.offer, text); }
  await admin('/admin/storefront', 'PUT', { banner, popup });
});

test('a banner saved with a single image still works', async () => {
  const { Setting } = await import('../server/models.js');
  await Setting.updateOne({ _id: 'storefront' }, { $set: { value: { banner: { image: '/img/tee.svg', title: 'Old' } } } }, { upsert: true });
  const { banner } = (await alice('/config')).body;
  assert.deepEqual(banner, { visible: true, images: ['/img/tee.svg'], crops: [], offer: 'Up to 30% off' });
  await Setting.deleteOne({ _id: 'storefront' });
});

test('privacy and terms pages', async () => {
  const get = (page) => client()(`/legal/${page}`);
  for (const page of ['privacy', 'terms']) {
    const { status, body } = await get(page);
    assert.equal(status, 200);
    assert.ok(body.sections.length > 5 && body.sections.every((s) => s.title && (s.text || s.list?.length)));
    assert.ok(body.sections.some((s) => s.title === 'Grievance officer'));
  }
  for (const page of ['other', 'constructor']) assert.equal((await get(page)).status, 404);
});

test('favourites belong to the account', async () => {
  const [tee, polo, shirt] = ['Classic Crew Tee', 'Pique Polo', 'Oxford Shirt'].map((n) => byName(n).id);
  const get = async (who) => (await who('/favourites')).body.favourites;
  assert.equal((await client()('/favourites')).status, 401);
  await alice(`/favourites/${tee}`, 'PUT');
  await alice(`/favourites/${tee}`, 'PUT'); // no duplicates
  const merged = await alice('/favourites/merge', 'POST', { ids: [shirt, polo, tee, 'a'.repeat(24)] }); // unknown product is ignored
  assert.deepEqual(merged.body.favourites, [shirt, polo, tee]);
  assert.deepEqual(await get(bob), []); // private to each customer
  await alice(`/favourites/${polo}`, 'DELETE');
  assert.deepEqual(await get(alice), [shirt, tee]);
  await admin(`/admin/products/${shirt}`, 'PATCH', { active: false });
  assert.deepEqual(await get(alice), [tee]);
  await admin(`/admin/products/${shirt}`, 'PATCH', { active: true });
  assert.deepEqual(await get(alice), [shirt, tee]);
  assert.equal((await alice(`/favourites/${'a'.repeat(24)}`, 'PUT')).status, 404);
  assert.equal((await alice('/favourites/merge', 'POST', { ids: ['bad'] })).status, 400);
  assert.equal((await alice('/auth/me')).body.user.favourites, undefined);
});

test('two buyers cannot oversell the last units', async () => {
  const results = await Promise.all([alice, bob].map((c) => c('/orders', 'POST', order([item('Oxford Shirt', 2, 'XXL')]))));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  assert.equal(await stock('Oxford Shirt', 'XXL'), 1);
  assert.equal(await stock('Oxford Shirt', 'M'), 14); // other sizes untouched
});

test('a failed line releases earlier reservations and coupon use', async () => {
  const { reserve } = await import('../server/inventory.js');
  const before = await stock('Pique Polo');
  const coupon = await Coupon.findOne({ code: 'WELCOME10' });
  const { inTransaction } = await import('../server/db.js');
  await assert.rejects(inTransaction((session) => reserve([{ product: byName('Pique Polo').id, size: 'M', qty: 1, name: 'Polo' }, { product: byName('Heavyweight Hoodie').id, size: 'XXL', qty: 1, name: 'Hoodie' }], coupon, session)));
  assert.equal(await stock('Pique Polo'), before);
  assert.equal((await Coupon.findById(coupon._id)).used, coupon.used);
});

test('admin routes are protected on the server', async () => {
  for (const [path, method] of [['/admin/summary'], ['/admin/products'], ['/admin/products', 'POST'], ['/admin/orders'], ['/admin/coupons', 'POST'], ['/admin/images/auth', 'POST']]) {
    assert.equal((await client()(path, method, method && {})).status, 401, path);
    assert.equal((await alice(path, method, method && {})).status, 403, path); // role in register body is ignored
  }
});

test('ImageKit upload credentials are signed and never include the private key', async () => {
  delete process.env.IMAGEKIT_PUBLIC_KEY; delete process.env.IMAGEKIT_PRIVATE_KEY;
  assert.equal((await admin('/admin/images/auth', 'POST')).status, 503);
  Object.assign(process.env, { IMAGEKIT_PUBLIC_KEY: 'public_unit', IMAGEKIT_PRIVATE_KEY: 'private_unit' });
  const { status, body } = await admin('/admin/images/auth', 'POST');
  assert.equal(status, 200);
  assert.equal(body.signature, crypto.createHmac('sha1', 'private_unit').update(body.token + body.expire).digest('hex'));
  assert.ok(body.expire > Date.now() / 1000 && body.expire < Date.now() / 1000 + 3600);
  assert.ok(!JSON.stringify(body).includes('private_unit'));
});

test('every product gets a unique, permanent code', async () => {
  const list = async () => (await admin('/admin/products')).body.products;
  const old = await Product.collection.insertOne({ name: 'Old Tee', description: 'Saved before codes.', category: 'Tops', image: '/img/tee.svg', price: 100, sizes: [{ size: 'M', stock: 1 }], lowStockAt: 0, active: false });
  const body = { name: 'Coded Tee', description: 'A plain cotton tee.', category: 'Tops', image: '/img/tee.svg', price: 19900, sizes: [{ size: 'M', stock: 5 }], lowStockAt: 2, active: false, code: 'NS-1001' };
  const made = await Promise.all([1, 2, 3].map(() => admin('/admin/products', 'POST', body)));
  assert.ok(made.every((r) => r.status === 201));
  const all = await list();
  assert.ok(all.every((p) => /^NS-\d+$/.test(p.code)));
  assert.equal(new Set(all.map((p) => p.code)).size, all.length);
  const { _id, code } = made[0].body.product;
  const jeans = all.find((p) => p.name === 'Slim Fit Jeans');
  const find = async (q) => (await alice(`/products?q=${q}`)).body.products.map((p) => p.name);
  for (const q of [jeans.code, jeans.code.toLowerCase(), jeans.code.replace('-', ''), jeans.code.slice(3)]) assert.deepEqual(await find(q), ['Slim Fit Jeans'], q);
  assert.ok((await find('ns-10')).length > 5); // partly typed
  for (const q of ['10', 'NS-9999', code]) assert.deepEqual(await find(q), [], q); // the last one is deactivated
  const tee = all.find((p) => p.name === 'Classic Crew Tee');
  assert.equal((await alice(`/products/${tee._id}`)).body.product.code, tee.code); // shown on the product page
  assert.equal((await admin(`/admin/products/${_id}`, 'PATCH', { code: 'NS-9999', price: 20000 })).body.product.code, code);
  assert.deepEqual((await list()).map((p) => p.code), all.map((p) => p.code)); // stable on reload
  await Product.deleteMany({ _id: { $in: [old.insertedId, ...made.map((r) => r.body.product._id)] } });
});

test('admin can create, edit and deactivate a product', async () => {
  const body = { name: 'Test Vest', description: 'A plain cotton vest.', category: 'Tops', image: '/img/tee.svg', price: 19900, sizes: [{ size: 'M', stock: 5 }], lowStockAt: 2, active: true };
  assert.equal((await admin('/admin/products', 'POST', { ...body, price: -5 })).status, 400);
  assert.equal((await admin('/admin/products', 'POST', { ...body, sizes: [{ size: '32', stock: 1 }] })).status, 400);
  const made = await admin('/admin/products', 'POST', body);
  const id = made.body.product._id;
  assert.equal((await admin(`/admin/products/${id}`, 'PATCH', { price: 25000 })).body.product.price, 25000);
  await admin(`/admin/products/${id}`, 'PATCH', { active: false });
  assert.equal((await alice(`/products/${id}`)).status, 404);
  assert.equal((await alice('/cart/quote', 'POST', { items: [{ productId: id, size: 'M', qty: 1 }] })).status, 400);
});

test('a product can have several pictures', async () => {
  const body = { name: 'Photo Vest', description: 'A plain cotton vest.', category: 'Tops', image: '/img/tee.svg', price: 19900, sizes: [{ size: 'M', stock: 5 }], lowStockAt: 2, active: true };
  const more = ['https://ik.imagekit.io/demo/back.jpg', '/img/banner.svg'];
  const id = (await admin('/admin/products', 'POST', { ...body, moreImages: more })).body.product._id;
  const images = async () => (await alice(`/products/${id}`)).body.product.images;
  const change = (b) => admin(`/admin/products/${id}`, 'PATCH', b);
  assert.deepEqual(await images(), ['/img/tee.svg', ...more]);
  await change({ price: 25000 });
  assert.equal((await images()).length, 3); // other edits leave the pictures alone
  for (const bad of [['javascript:alert(1)'], Array(8).fill('/img/tee.svg')]) assert.equal((await change({ moreImages: bad })).status, 400);
  await change({ image: more[1], moreImages: ['/img/tee.svg'] });
  assert.deepEqual(await images(), [more[1], '/img/tee.svg']);
  await change({ moreImages: [] });
  assert.deepEqual(await images(), [more[1]]);
  // Products saved before this have no moreImages at all.
  await Product.collection.updateOne({ name: 'Photo Vest' }, { $unset: { moreImages: '' } });
  assert.deepEqual(await images(), [more[1]]);
  await Product.deleteOne({ _id: id });
});

const sign = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');
const online = () => alice('/orders', 'POST', order([item('Classic Crew Tee')], { paymentMethod: 'online' }));
const hook = async (gatewayOrderId, secret = 'hook-secret') => {
  const body = JSON.stringify({ event: 'order.paid', payload: { order: { entity: { id: gatewayOrderId } }, payment: { entity: { id: 'pay_hook' } } } });
  return (await fetch(`${base}/webhooks/razorpay`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-razorpay-signature': sign(secret, body) }, body })).status;
};

test('Razorpay payment, status order, refund flag and timeline', async () => {
  const { _id: id, gatewayOrderId } = (await online()).body.order;
  assert.equal((await admin(`/admin/orders/${id}`, 'PATCH', { status: 'confirmed' })).status, 409); // unpaid
  const verify = (signature) => alice(`/orders/${id}/verify-payment`, 'POST', { paymentId: 'pay_1', signature });
  assert.equal((await verify('forged')).status, 400);
  const good = sign('unit-secret', `${gatewayOrderId}|pay_1`);
  assert.equal((await verify(good)).body.order.paymentStatus, 'paid');
  await verify(good); // repeat is harmless
  assert.equal((await admin(`/admin/orders/${id}`, 'PATCH', { status: 'delivered' })).status, 409); // cannot skip
  await admin(`/admin/orders/${id}`, 'PATCH', { status: 'confirmed' });
  const cancelled = await admin(`/admin/orders/${id}`, 'PATCH', { status: 'cancelled' });
  assert.equal(cancelled.body.order.paymentStatus, 'refund_due');
  assert.deepEqual(cancelled.body.order.timeline.map((t) => t.status), ['placed', 'paid', 'confirmed', 'cancelled']);
});

test('dashboard figures add up', async () => {
  const { Order } = await import('../server/models.js');
  const { body } = await admin('/admin/summary');
  const orders = await Order.find().lean();
  const received = orders.filter((o) => o.status !== 'cancelled' && (o.paymentStatus === 'paid' || o.status === 'delivered'));
  const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
  assert.equal(body.revenue, sum(received, (o) => o.total));
  assert.equal(sum(Object.values(body.byStatus), (n) => n), orders.length);
  assert.equal(body.sales.length, 30);
  assert.deepEqual([sum(body.sales, (s) => s.total), sum(body.sales, (s) => s.orders)], [body.revenue, received.length]); // every test order is from today
  const unpaid = (await online()).body.order; // an online order that is not paid cannot be shipped yet
  const after = (await admin('/admin/summary')).body;
  assert.deepEqual([after.toShip, after.recent[0].orderNo], [body.toShip, unpaid.orderNo]);
  assert.ok(after.recent.length <= 5 && after.bestSellers.every((p, i, all) => !i || p.qty <= all[i - 1].qty));
});

test('order subsections hold the right orders', async () => {
  const { Order } = await import('../server/models.js');
  const every = await Order.find().lean();
  const rules = {
    all: () => true, new: (o) => o.status === 'placed', confirmed: (o) => o.status === 'confirmed', shipped: (o) => o.status === 'shipped', delivered: (o) => o.status === 'delivered',
    paid: (o) => o.paymentStatus === 'paid', unpaid: (o) => o.paymentStatus === 'pending' && o.status !== 'cancelled', cancelled: (o) => o.status === 'cancelled', refunds: (o) => o.paymentStatus.startsWith('refund'),
  };
  for (const [section, rule] of Object.entries(rules)) {
    const { orders, counts } = (await admin(`/admin/orders?section=${section}`)).body;
    const wanted = every.filter(rule).map((o) => String(o._id));
    assert.ok(orders.every((o) => wanted.includes(o._id)), section);
    assert.equal(orders.length, Math.min(25, wanted.length), section);
    assert.equal(counts[section], wanted.length, section);
  }
  const { orderNo } = every.find(rules.cancelled);
  const found = async (section) => (await admin(`/admin/orders?section=${section}&q=${orderNo}`)).body;
  assert.deepEqual([(await found('cancelled')).orders.length, (await found('shipped')).orders.length, (await found('shipped')).counts.all], [1, 0, 1]); // search works inside a section
  assert.equal((await admin('/admin/orders?section=other')).status, 400);
});

test('webhook records payment once and rejects bad signatures', async () => {
  const { _id: id, gatewayOrderId } = (await online()).body.order;
  assert.equal(await hook(gatewayOrderId, 'wrong'), 400);
  assert.equal((await alice(`/orders/${id}`)).body.order.paymentStatus, 'pending');
  assert.equal(await hook(gatewayOrderId), 200);
  assert.equal(await hook(gatewayOrderId), 200);
  const o = (await alice(`/orders/${id}`)).body.order;
  assert.equal(o.paymentStatus, 'paid');
  assert.equal(o.timeline.filter((t) => t.status === 'paid').length, 1);
});

test('payment arriving after cancellation is flagged for refund', async () => {
  const { _id: id, gatewayOrderId } = (await online()).body.order;
  await alice(`/orders/${id}/cancel`, 'POST', {});
  await hook(gatewayOrderId);
  assert.equal((await alice(`/orders/${id}`)).body.order.paymentStatus, 'refund_due');
});

test('a size is required and must exist for the product', async () => {
  for (const size of [undefined, '', '32', 'XS'])
    assert.equal((await alice('/cart/quote', 'POST', { items: [{ productId: byName('Classic Crew Tee').id, size, qty: 1 }] })).status, 400, `size ${size}`);
});

test('the cart belongs to the account', async () => {
  const cara = client(), dev = client(), visitor = client();
  for (const [c, name] of [[cara, 'cara'], [dev, 'dev']]) await c('/auth/register', 'POST', { name, email: `${name}@example.com`, password });
  const [tee, polo, jeans] = [item('Classic Crew Tee', 2), item('Pique Polo', 3), item('Slim Fit Jeans', 1)];
  const at = (i) => `/cart/items/${i.productId}/${i.size}`;
  const get = async (who) => (await who('/cart')).body.cart;
  for (const [path, method, body] of [['/cart'], ['/cart/merge', 'POST', { items: [] }], ['/cart/items', 'POST', tee], [at(tee), 'PUT', { qty: 1 }], [at(tee), 'DELETE'], ['/cart', 'DELETE']])
    assert.equal((await visitor(path, method, body)).status, 401, `${method} ${path}`);
  assert.equal((await visitor('/cart/quote', 'POST', { items: [tee] })).status, 200); // visitors can still see totals

  assert.deepEqual((await cara('/cart/items', 'POST', tee)).body.cart, [tee]);
  const guest = [{ ...tee, qty: 1 }, polo, { ...polo, size: '32' }, { ...polo, productId: 'a'.repeat(24) }]; // wrong size and unknown product are ignored
  assert.deepEqual((await cara('/cart/merge', 'POST', { items: guest })).body.cart, [tee, polo]); // the higher quantity is kept
  assert.deepEqual((await cara('/cart/merge', 'POST', { items: guest })).body.cart, [tee, polo]); // merging again changes nothing
  assert.deepEqual(await get(dev), []); // private to each customer

  await Promise.all([cara('/cart/items', 'POST', jeans), cara('/cart/items', 'POST', jeans)]); // two devices at once
  assert.deepEqual(await get(cara), [tee, polo, { ...jeans, qty: 2 }]);
  for (let n = 0; n < 15; n++) { // repeated, because a lost update only shows up sometimes
    await dev('/cart', 'DELETE');
    await Promise.all([dev('/cart/items', 'POST', jeans), dev('/cart/items', 'POST', jeans), dev('/cart/merge', 'POST', { items: [polo] }), dev('/cart/merge', 'POST', { items: [{ ...polo, qty: 5 }] })]);
    const both = await get(dev);
    assert.deepEqual([both.length, both.find((l) => l.productId === jeans.productId).qty, both.find((l) => l.productId === polo.productId).qty], [2, 2, 5]);
  }
  assert.equal((await cara('/cart/items', 'POST', { ...polo, qty: 9 })).body.cart[1].qty, 10); // capped
  assert.equal((await cara(at(polo), 'PUT', { qty: 4 })).body.cart[1].qty, 4);
  for (const qty of [0, 11, 1.5, '2']) assert.equal((await cara(at(polo), 'PUT', { qty })).status, 400);
  assert.equal((await cara('/cart/items', 'POST', { ...polo, size: '32' })).status, 400);
  assert.equal((await cara('/cart/items', 'POST', { ...polo, productId: 'a'.repeat(24) })).status, 404);
  assert.deepEqual((await cara(at(polo), 'DELETE')).body.cart, [tee, { ...jeans, qty: 2 }]);

  assert.equal((await cara('/orders', 'POST', order([tee]))).status, 201);
  assert.deepEqual(await get(cara), [{ ...jeans, qty: 2 }]); // only what was ordered is removed
  assert.equal((await cara('/auth/me')).body.user.cart, undefined);
  assert.deepEqual((await cara('/cart', 'DELETE')).body.cart, []);
});

test('size and price filters', async () => {
  const find = async (query) => (await alice('/products?' + query)).body.products;
  const all = await find('');
  const names = (list) => list.map((p) => p.name).sort();
  const inSize = (...s) => names(all.filter((p) => p.sizes.some((v) => s.includes(v.size) && (v.inStock ?? v.stock > 0))));
  assert.ok(inSize('XL').length && inSize('32').length);
  assert.deepEqual(names(await find('size=XL')), inSize('XL'));
  assert.deepEqual(names(await find('size=XL,32')), inSize('XL', '32')); // any of the sizes
  const rupees = all.map((p) => p.price / 100);
  const { priceRange } = (await alice('/products?size=XL&max=600')).body; // the slider's ends do not move with the filters
  assert.deepEqual(priceRange, { min: Math.floor(Math.min(...rupees) / 50) * 50, max: Math.ceil(Math.max(...rupees) / 50) * 50 });
  const { id } = byName('Pique Polo');
  const set = (n) => Product.updateOne({ _id: id, 'sizes.size': 'XL' }, { $set: { 'sizes.$.stock': n } });
  const before = await stock('Pique Polo', 'XL');
  await set(0);
  assert.ok(!names(await find('size=XL')).includes('Pique Polo')); // sold out in that size
  await set(before);
  assert.deepEqual(names(await find('min=499&max=899')), names(all.filter((p) => p.price >= 49900 && p.price <= 89900))); // both ends included
  assert.deepEqual(names(await find('max=899&size=XL&category=Tops')), names(all.filter((p) => p.price <= 89900 && inSize('XL').includes(p.name))));
  for (const bad of ['min=-1', 'max=abc', 'max=1.5']) assert.equal((await alice('/products?' + bad)).status, 400, bad);
});

test('seeded sale prices can be added and removed', async () => {
  const { startSale, endSale } = await import('../server/sale-data.js');
  const prices = async () => (await Product.find().sort({ _id: 1 }).lean()).map((p) => [p.name, p.price, p.mrp ?? null]);
  const shirt = byName('Oxford Shirt').id;
  await admin(`/admin/products/${shirt}`, 'PATCH', { price: 145000 }); // changed by the admin, so left alone
  const before = await prices();
  assert.equal(await startSale(), 5);
  assert.equal(await startSale(), 0); // running it again does not discount twice
  const during = await prices();
  for (const [i, [name, price, mrp]] of before.entries()) {
    const [, now, was] = during[i];
    if (was === mrp) assert.equal(now, price, name);
    else assert.ok(was === price && now < price && now > price / 2, name);
  }
  assert.equal((await alice('/cart/quote', 'POST', { items: [item('Slim Fit Jeans')] })).body.subtotal, 139900); // the sale price is charged
  assert.equal(await endSale(), 5);
  assert.deepEqual(await prices(), before);
  await admin(`/admin/products/${shirt}`, 'PATCH', { price: 149900 });
});

test('the admin can hide the free shipping message', async () => {
  const config = async () => (await client()('/config')).body;
  const { topBar, banner, popup, freeShippingFrom } = await config();
  assert.deepEqual(topBar, { visible: true });
  assert.equal((await alice('/admin/storefront', 'PUT', { topBar: { visible: false }, banner, popup })).status, 403);
  assert.equal((await admin('/admin/storefront', 'PUT', { topBar: { visible: 'no' }, banner, popup })).status, 400);
  assert.equal((await admin('/admin/storefront', 'PUT', { topBar: { visible: false }, banner, popup })).status, 200);
  const now = await config();
  assert.deepEqual([now.topBar, now.freeShippingFrom], [{ visible: false }, freeShippingFrom]); // only the message goes
  await admin('/admin/storefront', 'PUT', { topBar, banner, popup });
});

test('banner crops are checked, saved and dropped with their picture', async () => {
  const { banner, popup } = (await alice('/config')).body;
  assert.deepEqual(banner.crops, []);
  const save = (crops, images = banner.images) => admin('/admin/storefront', 'PUT', { banner: { ...banner, images, crops }, popup });
  const crop = { src: '/img/banner.svg', wide: { x: 0.2, y: 0, w: 0.5, h: 0.6 }, phone: null };
  for (const wide of [{ x: 0.8, y: 0, w: 0.5, h: 0.6 }, { x: -1, y: 0, w: 0.5, h: 0.6 }, { x: 0, y: 0, w: 0, h: 1 }, 'all']) assert.equal((await save([{ ...crop, wide }])).status, 400);
  assert.equal((await save([crop, { ...crop, src: '/img/removed.svg' }])).status, 200);
  assert.deepEqual((await alice('/config')).body.banner.crops, [crop]);
  await save([crop], ['/img/tee.svg']);
  assert.deepEqual((await alice('/config')).body.banner.crops, []);
  await save([]);
});

const place = async (name, extra) => (await alice('/orders', 'POST', order([item(name)], extra))).body.order;
const setStatus = (id, status) => admin(`/admin/orders/${id}`, 'PATCH', { status });

test('invoice numbers are given out when an order ships, without gaps, and never change', async () => {
  const { Order, Counter } = await import('../server/models.js');
  const ids = []; for (let i = 0; i < 4; i++) ids.push((await place('Cotton Shorts'))._id);
  for (const id of ids) await setStatus(id, 'confirmed');
  await setStatus(ids[0], 'cancelled'); // never gets a number
  process.env.STORE_GSTIN = '27AAPFU0939F1ZV'; process.env.STORE_ADDRESS = '1 Test Road, Mumbai';
  const before = (await Counter.findOne({ _id: /^invoice:/ }))?.seq || 0;
  await Promise.all([...ids, ids[1], ids[2]].map((id) => setStatus(id, 'shipped')));
  delete process.env.STORE_GSTIN; delete process.env.STORE_ADDRESS;
  const numbers = (await Order.find({ _id: { $in: ids }, invoice: { $exists: true } })).map((o) => o.invoice.number).sort();
  assert.equal(numbers.length, 3);
  numbers.forEach((n, i) => { assert.match(n, /^NS\/\d\d-\d\d\/\d{5}$/); assert.ok(n.length <= 16); assert.equal(Number(n.slice(-5)), before + 1 + i); });
  const inv = (await alice(`/orders/${ids[1]}/invoice`)).body; // still a tax invoice after the setting was removed
  assert.equal(inv.title, 'Tax invoice');
  assert.equal(inv.gst.taxable + inv.gst.cgst + inv.gst.sgst, inv.order.total);
  assert.equal(inv.gst.lines[0].hsn, '6203');
  const pdf = await (await import('../server/invoice-pdf.js')).invoicePdf(inv);
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.equal((await alice(`/orders/${ids[0]}/invoice`)).body.title, 'Order summary');
});

test('refunds go through Razorpay once', async () => {
  const due = async () => { const o = (await online()).body.order; await hook(o.gatewayOrderId); await alice(`/orders/${o._id}/cancel`, 'POST', {}); return o; };
  const refund = async (o) => (await setStatus(o._id, 'refunded'));
  const a = await due(); gateway.refunds = [];
  const [first, second] = await Promise.all([refund(a), refund(a)]);
  assert.ok([first, second].some((r) => r.body.order?.paymentStatus === 'refunded'));
  assert.ok(gateway.refunds.every(([key, amount]) => key === gateway.refunds[0][0] && amount === a.total)); // same key: Razorpay makes one refund
  assert.equal((await alice(`/orders/${a._id}`)).body.order.timeline.filter((t) => t.status === 'refunded').length, 1);
  assert.equal((await refund(a)).status, 409);

  const b = await due(); gateway.down = true;
  assert.equal((await refund(b)).status, 502);
  assert.equal((await alice(`/orders/${b._id}`)).body.order.paymentStatus, 'refund_due');
  gateway.down = false; gateway.refund = 'failed'; gateway.refunds = [];
  assert.equal((await refund(b)).body.order.paymentStatus, 'refund_due');
  gateway.refund = 'pending';
  assert.equal((await refund(b)).body.order.paymentStatus, 'refund_processing');
  assert.notEqual(gateway.refunds[0][0], gateway.refunds[1][0]); // a new try after a definite failure
  gateway.refund = 'processed';
  assert.equal((await refund(b)).body.order.paymentStatus, 'refunded'); // "check refund"
  assert.equal(gateway.refunds.length, 2); // checking does not start another
});

test('unpaid online orders expire and return their stock, unless Razorpay has the money', async () => {
  const { Order } = await import('../server/models.js');
  const { expireUnpaid } = await import('../server/unpaid.js');
  const old = async () => { const o = (await online()).body.order; await Order.collection.updateOne({ orderNo: o.orderNo }, { $set: { createdAt: new Date(Date.now() - 31 * 60e3) } }); return o._id; };
  const now = async (id) => { const o = (await alice(`/orders/${id}`)).body.order; return [o.status, o.paymentStatus]; };
  await Order.updateMany({ paymentStatus: 'pending', paymentMethod: 'online' }, { sample: true }); // leave other tests' orders alone
  const had = await stock('Classic Crew Tee'), fresh = (await online()).body.order._id, id = await old();
  gateway.down = true; await expireUnpaid({ now: true });
  assert.deepEqual(await now(id), ['placed', 'pending']); // could not ask, so nothing changes
  gateway.down = false; gateway.payments = []; await Promise.all([expireUnpaid({ now: true }), expireUnpaid({ now: true })]);
  assert.deepEqual([await now(id), await now(fresh)], [['cancelled', 'pending'], ['placed', 'pending']]);
  assert.equal(await stock('Classic Crew Tee'), had - 1); // only the fresh order still holds stock
  const paid = await old(); gateway.payments = [{ id: 'pay_late', status: 'captured' }]; await expireUnpaid({ now: true }); gateway.payments = [];
  assert.deepEqual(await now(paid), ['placed', 'paid']);
});

test('order emails and password reset', async () => {
  const { useTransport } = await import('../server/email.js');
  const sent = []; useTransport({ sendMail: async (m) => { if (m.to === 'broken@example.com') throw new Error('refused'); sent.push(m); } });
  assert.equal((await client()('/auth/forgot', 'POST', { email: 'alice@example.com' })).status, 503); // not set up
  Object.assign(process.env, { SMTP_HOST: 'smtp.test', MAIL_FROM: 'shop@example.com', SITE_URL: 'https://shop.example/' });
  try {
    const o = await place('Pocket Tee', { customer: { ...customer, name: '<b>Eve</b>' } });
    assert.ok(sent.at(-1).subject.includes(o.orderNo) && sent.at(-1).html.includes('&#60;b&#62;') && !sent.at(-1).html.includes('<b>Eve'));
    assert.ok(sent.at(-1).text.includes(`https://shop.example/orders/${o._id}`));
    assert.ok(await place('Pocket Tee', { customer: { ...customer, email: 'broken@example.com' } })); // a failed email never fails the order

    sent.length = 0;
    const guest = client();
    for (const email of ['nobody@example.com', 'admin@example.com']) assert.deepEqual((await guest('/auth/forgot', 'POST', { email })).body, { ok: true });
    assert.equal(sent.length, 0);
    const visitor = client(); await visitor('/auth/register', 'POST', { name: 'Reset Me', email: 'reset@example.com', password });
    await guest('/auth/forgot', 'POST', { email: 'reset@example.com' });
    const token = sent.at(-1).text.match(/reset-password#(\S+)/)[1];
    const { User } = await import('../server/models.js');
    assert.ok(!JSON.stringify(await User.findOne({ email: 'reset@example.com' }).select('+resetHash')).includes(token));
    assert.equal((await guest('/auth/reset', 'POST', { token, password: 'short' })).status, 400);
    assert.equal((await guest('/auth/reset', 'POST', { token, password: 'brand-new-pass' })).body.user.email, 'reset@example.com');
    assert.equal((await guest('/auth/reset', 'POST', { token, password: 'another-pass' })).status, 400); // works once
    assert.equal((await visitor('/auth/me')).body.user, null); // signed out on other devices
    assert.equal((await guest('/auth/me')).body.user.email, 'reset@example.com');
    assert.equal((await client()('/auth/login', 'POST', { email: 'reset@example.com', password })).status, 401);
  } finally { for (const k of ['SMTP_HOST', 'MAIL_FROM', 'SITE_URL']) delete process.env[k]; }
});

test('lists come in pages', async () => {
  const { Order } = await import('../server/models.js');
  const first = (await alice('/orders')).body, second = (await alice('/orders?page=2')).body;
  assert.ok(first.total > 10 && first.orders.length === 10 && second.orders.length > 0);
  assert.ok(!second.orders.some((o) => first.orders.some((f) => f._id === o._id)));
  const all = (await admin('/admin/orders')).body;
  assert.deepEqual([all.total, all.orders.length], [await Order.countDocuments(), Math.min(25, all.total)]);
  const copies = Array.from({ length: 30 }, (_, i) => ({ name: `Paged Vest ${i}`, category: 'Tops', description: 'Only for this test.', image: '/img/tee.svg', price: 10000, sizes: [{ size: 'M', stock: 1 }] }));
  await Product.insertMany(copies);
  const seen = [];
  for (let page = 1, pages = 1; page <= pages; page++) { const b = (await alice(`/products?sort=price_asc&page=${page}`)).body; pages = b.pages; seen.push(...b.products.map((p) => p.id)); assert.ok(b.products.length <= 24); }
  assert.deepEqual([new Set(seen).size, seen.length], [await Product.countDocuments({ active: true }), seen.length]);
  const search = (await alice('/products?q=paged&page=2')).body;
  assert.deepEqual([search.total, search.products.length], [30, 6]);
  assert.equal((await admin('/admin/products?q=paged%20vest')).body.total, 30);
  assert.equal((await alice(`/products?ids=${seen[0]},${seen[40]}`)).body.products.length, 2);
  for (const bad of ['page=0', 'page=x', 'ids=x']) assert.equal((await alice('/products?' + bad)).status, 400, bad);
  await Product.deleteMany({ name: /^Paged Vest/ });
});

test('checkout needs a real state, and pages carry a content security policy', async () => {
  assert.ok((await alice('/orders', 'POST', order([item('Pocket Tee')], { customer: { ...customer, state: 'Nowhere' } }))).body.details['customer.state']);
  assert.match((await fetch(`${base}/config`)).headers.get('content-security-policy'), /script-src 'self' https:\/\/\*\.razorpay\.com/);
});

test('the rate limit is shared through the database', async () => {
  const { RateLimit } = await import('../server/models.js');
  assert.ok((await RateLimit.findOne({ _id: /^sign-in:/ })).hits > 1);
  await RateLimit.updateOne({ _id: /^sign-in:/ }, { hits: 30 }); // as if other servers had counted them
  const attempt = () => client()('/auth/login', 'POST', { email: 'x@example.com', password: 'x' });
  assert.equal((await attempt()).status, 429);
  await RateLimit.updateOne({ _id: /^sign-in:/ }, { expiresAt: new Date(0) });
  assert.equal((await attempt()).status, 401);
});

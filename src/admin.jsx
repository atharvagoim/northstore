import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, useLoad, rupees, when, SIZES, Field, Status, Loading, Pager } from './lib.jsx';
import { likelyHsn } from './hsn.js';
import { Overview } from './admin-overview.jsx';
import { Storefront } from './admin-storefront.jsx';
import { Stars } from './reviews.jsx';
import { sized } from './images.js';
import { ProductImages } from './product-images.jsx';

export default function Admin() {
  const [tab, setTab] = useState('Overview');
  const show = (t) => { setTab(t); window.scrollTo(0, 0); };
  const Tab = { Overview, Orders, Products, Discounts, Reviews, Storefront }[tab];
  return (
    <div className="admin">
      <div className="admin-body">
      <nav className="tabs" aria-label="Dashboard sections">{['Overview', 'Orders', 'Products', 'Discounts', 'Reviews', 'Storefront'].map((t) => <button key={t} aria-current={t === tab ? 'page' : undefined} onClick={() => show(t)}>{t}</button>)}</nav>
      <div className="admin-main" key={tab}><Tab open={show} /></div>
      </div>
    </div>
  );
}

const NEXT = { placed: ['confirmed', 'Confirm order'], confirmed: ['shipped', 'Mark as shipped'], shipped: ['delivered', 'Mark as delivered'] };

function OrderCard({ o, update }) {
  const c = o.customer;
  const [next, action] = NEXT[o.status] || [];
  const unpaid = o.paymentMethod === 'online' && o.paymentStatus === 'pending' && o.status !== 'cancelled'; // cannot be sent yet
  return (
    <article className="order-card">
      <header>
        <div><h3>{o.orderNo}</h3><Status value={o.status} /><Status value={o.paymentStatus} /></div>
        <div className="sum"><b>{rupees(o.total)}</b><small>{o.paymentMethod === 'cod' ? 'Cash on delivery' : 'Online payment'}</small></div>
      </header>
      <div className="order-info">
        <section>
          <h4>Items</h4>
          {o.items.map((l) => (
            <div className="order-line" key={l.product + l.size}><img src={sized(l.image, 112)} alt="" /><p><b>{l.name}</b><br />Size {l.size} · Qty {l.qty}{l.code && <><br /><small>{l.code}</small></>}</p></div>
          ))}
        </section>
        <section><h4>Customer</h4><p><b>{c.name}</b><br /><a href={`tel:${c.phone}`}>{c.phone}</a><br /><small>Ordered {when(o.createdAt)}</small></p></section>
        <section><h4>Deliver to</h4><p>{c.address}<br />{c.city}, {c.state} {c.pincode}</p></section>
      </div>
      <footer>
        {next && !unpaid && <button className="primary" onClick={() => update(o, next)}>{action}</button>}
        {unpaid && <span className="muted">Waiting for the customer to pay</span>}
        {o.paymentStatus === 'refund_due' && <button className="primary" onClick={() => update(o, 'refunded')}>{o.gatewayPaymentId ? `Refund ${rupees(o.total)}` : 'Mark as refunded'}</button>}
        {o.paymentStatus === 'refund_processing' && <button onClick={() => update(o, 'refunded')}>Check refund</button>}
        <Link className="button" to={`/orders/${o._id}/invoice`}>{['shipped', 'delivered'].includes(o.status) ? 'Invoice' : 'Order summary'}</Link>
        {['placed', 'confirmed'].includes(o.status) && <button className="link cancel" onClick={() => update(o, 'cancelled')}>Cancel order</button>}
      </footer>
    </article>
  );
}

const SECTIONS = { all: 'All', new: 'New', confirmed: 'Confirmed', shipped: 'Shipped', delivered: 'Delivered', paid: 'Paid', unpaid: 'Unpaid', cancelled: 'Cancelled', refunds: 'Refunds' };

function Orders() {
  const [section, setSection] = useState('all');
  const [counts, setCounts] = useState({}); // kept while another section loads
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => { const t = setTimeout(() => { if (text.trim() !== q) { setQ(text.trim()); setPage(1); } }, 300); return () => clearTimeout(t); }, [text, q]);
  const { data, error, reload } = useLoad(`/admin/orders?${new URLSearchParams({ section, page, ...(q && { q }) })}`);
  useEffect(() => { if (data) setCounts(data.counts); }, [data]);
  const [message, setMessage] = useState('');
  const update = async (o, next) => {
    if (next === 'cancelled' && !window.confirm(`Cancel ${o.orderNo}?`)) return;
    if (next === 'refunded' && o.paymentStatus === 'refund_due' && o.gatewayPaymentId && !window.confirm(`Send ${rupees(o.total)} back to ${o.customer.name}?`)) return;
    setMessage('');
    try {
      const { order } = await api(`/admin/orders/${o._id}`, { method: 'PATCH', body: { status: next } });
      if (next === 'refunded' && order.paymentStatus === 'refund_due') setMessage('Razorpay could not make this refund. Try again, or check the Razorpay dashboard.');
      if (next === 'refunded' && order.paymentStatus === 'refund_processing') setMessage('Razorpay is still working on this refund.');
    } catch (e) { setMessage(e.message); }
    reload();
  };
  return (
    <>
      <div className="toolbar">
        <input type="search" placeholder="Search order number, name, phone or product code" value={text} maxLength={60} onChange={(e) => setText(e.target.value)} aria-label="Search orders" />
      </div>
      <div className="sections" role="group" aria-label="Show orders">
        {Object.entries(SECTIONS).map(([key, name]) => <button key={key} aria-pressed={key === section} onClick={() => { setSection(key); setPage(1); setMessage(''); }}>{name}{counts[key] !== undefined && <span>{counts[key]}</span>}</button>)}
      </div>
      {message && <p className="notice bad">{message}</p>}
      {!data ? <Loading error={error} /> : !data.orders.length ? <p className="muted">{q ? `No orders match "${q}".` : section === 'all' ? 'No orders yet.' : 'No orders here right now.'}</p> : data.orders.map((o) => (
        <OrderCard key={o._id} o={o} update={update} />
      ))}
      <Pager data={data} onPage={setPage} />
    </>
  );
}

const BLANK = { name: '', category: 'Tops', description: '', images: [], price: '', mrp: '', hsn: '', stock: {}, lowStockAt: '5', active: true };

function ProductRow({ p, edit, toggle }) {
  const left = p.sizes.reduce((n, v) => n + v.stock, 0);
  return (
    <article className={`order-card product-card ${p.active ? '' : 'dim'}`}>
      <header>
        <img src={sized(p.image, 160)} alt="" />
        <div className="about">
          <div className="title"><h3>{p.name}</h3>{!p.active && <span className="pill">Hidden</span>}{p.mrp > p.price && <span className="pill cancelled">On sale</span>}{!left && <span className="pill cancelled">Sold out</span>}</div>
          <small>{p.code} · {p.category} · {left} in stock</small>
          <ul className="stock-list" aria-label="Stock by size">{p.sizes.map((v) => <li key={v.size} className={!v.stock ? 'none' : v.stock <= p.lowStockAt ? 'few' : ''}>{v.size} <b>{v.stock}</b></li>)}</ul>
        </div>
        <div className="sum"><b>{rupees(p.price)}</b>{p.mrp > p.price && <small><s>{rupees(p.mrp)}</s></small>}</div>
      </header>
      <footer>
        <button className="primary" onClick={() => edit(p)}>Edit</button>
        {p.active && <Link className="button" to={`/product/${p._id}`}>View in shop</Link>}
        {p.active ? <button className="link cancel" onClick={() => toggle(p)}>Hide from shop</button> : <button onClick={() => toggle(p)}>Show in shop</button>}
      </footer>
    </article>
  );
}

function Products() {
  const [form, setForm] = useState(null);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => { const t = setTimeout(() => { if (search.trim() !== q) { setQ(search.trim()); setPage(1); } }, 300); return () => clearTimeout(t); }, [search, q]);
  const { data, error, reload } = useLoad(`/admin/products?${new URLSearchParams({ page, ...(q && { q }) })}`);
  const [uploading, setUploading] = useState(false);
  const [problem, setProblem] = useState(null);
  const input = (k) => ({ value: form[k], error: problem?.details?.[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) });
  const edit = (p) => { setProblem(null); setForm(p ? { ...p, images: [p.image, ...(p.moreImages || [])], price: String(p.price / 100), mrp: p.mrp ? String(p.mrp / 100) : '', hsn: p.hsn || '', stock: Object.fromEntries(p.sizes.map((v) => [v.size, String(v.stock)])), lowStockAt: String(p.lowStockAt) } : BLANK); window.scrollTo(0, 0); };
  const save = async (e) => {
    e.preventDefault(); setProblem(null);
    const { _id, name, category, description, images: [image, ...moreImages], active } = form;
    if (!image) return setProblem(Object.assign(new Error('Add at least one picture'), { details: { image: 'Add at least one picture' } }));
    const num = (v) => (v === '' ? undefined : Number(v));
    const sizes = SIZES[category].map((size) => ({ size, stock: Number(form.stock[size] || 0) }));
    const body = { name, category, description, image, moreImages, active, sizes, price: form.price === '' ? undefined : Math.round(Number(form.price) * 100), mrp: form.mrp === '' ? null : Math.round(Number(form.mrp) * 100), hsn: form.hsn.trim() || null, lowStockAt: num(form.lowStockAt) };
    try { await api(`/admin/products${_id ? `/${_id}` : ''}`, { method: _id ? 'PATCH' : 'POST', body }); setForm(null); reload(); }
    catch (err) { setProblem(err); }
  };
  // Ignored if another product was opened while a picture was uploading.
  const changeImages = (id) => (fn) => setForm((f) => (f && f._id === id ? { ...f, images: fn(f.images) } : f));
  const toggle = async (p) => { await api(`/admin/products/${p._id}`, { method: 'PATCH', body: { active: !p.active } }); reload(); };
  if (form) return (
    <form className="product-form" onSubmit={save} noValidate>
      <button type="button" className="link back" disabled={uploading} onClick={() => setForm(null)}>‹ All products</button>
      <h2>{form._id ? 'Edit product' : 'Add a product'}</h2>
      <ProductImages key={form._id || 'new'} images={form.images} change={changeImages(form._id)} uploading={uploading} setUploading={setUploading} error={problem?.details?.image} />
      <div className="pair">
        <Field label="Name" placeholder="Classic Crew Tee" {...input('name')} />
        <Field label="Category" as="select" {...input('category')}>{Object.keys(SIZES).map((c) => <option key={c}>{c}</option>)}</Field>
      </div>
      <Field label="Description" as="textarea" rows="3" placeholder="Fabric, fit and anything worth knowing" {...input('description')} />
      <div className="pair">
        <Field label="Price (₹)" type="number" min="1" step="0.01" placeholder="999" {...input('price')} />
        <Field label="Price before discount (₹, optional)" type="number" min="1" step="0.01" placeholder="Only if it is on sale" {...input('mrp')} />
      </div>
      <fieldset className="stock-sizes">
        <legend>How many do you have in each size?</legend>
        {SIZES[form.category].map((s) => (
          <Field key={s} label={s} type="number" min="0" placeholder="0" value={form.stock[s] ?? ''}
            onChange={(e) => setForm({ ...form, stock: { ...form.stock, [s]: e.target.value } })} />
        ))}
      </fieldset>
      <details key={problem?.details?.lowStockAt || problem?.details?.hsn ? 'error' : 'more'} open={Boolean(problem?.details?.lowStockAt || problem?.details?.hsn)}>
        <summary>More options</summary>
        <Field label="Warn me when a size has this many left" type="number" min="0" {...input('lowStockAt')} />
        <Field label="HSN code for the invoice" inputMode="numeric" maxLength={8} placeholder={`${likelyHsn(form)} (used if left empty)`} {...input('hsn')} />
        <p className="muted">Product code: {form.code || 'given automatically when you save'}</p>
      </details>
      {problem && <p className="notice bad" role="alert">{problem.message}</p>}
      <div className="row"><button className="primary" disabled={uploading}>{form._id ? 'Save changes' : 'Add product'}</button><button type="button" disabled={uploading} onClick={() => setForm(null)}>Cancel</button></div>
    </form>
  );
  return (
    <>
      <div className="toolbar">
        <input type="search" placeholder="Search by name, product code, category, price…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search products" />
        <button className="primary" onClick={() => edit()}>Add product</button>
      </div>
      {data && <p className="muted list-count" role="status">{`${data.total} product${data.total === 1 ? '' : 's'}${q ? ' found' : ''}`}</p>}
      {data && !data.products.length && <p className="notice">{q ? 'No products match your search.' : 'No products yet.'}</p>}
      {!data ? <Loading error={error} /> : data.products.map((p) => (
        <ProductRow key={p._id} p={p} edit={edit} toggle={toggle} />
      ))}
      <Pager data={data} onPage={setPage} />
    </>
  );
}

function ReviewCard({ r, remove }) {
  const p = r.product;
  return (
    <article className="order-card product-card">
      <header>
        {p && <img src={sized(p.image, 160)} alt="" />}
        <div className="about">
          <div className="title"><h3>{p?.name || 'Deleted product'}</h3></div>
          <Stars value={r.rating} />
          <p className="comment">{r.comment}</p>
          <small>{r.name} · {when(r.createdAt)}</small>
        </div>
      </header>
      <footer>
        {p?.active && <Link className="button" to={`/product/${p._id}`}>View in shop</Link>}
        <button className="link cancel" onClick={() => remove(r)}>Delete review</button>
      </footer>
    </article>
  );
}

function Reviews() {
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(`/admin/reviews?page=${page}`);
  const [message, setMessage] = useState('');
  const remove = async (r) => {
    if (!window.confirm(`Delete the review by ${r.name}?`)) return;
    setMessage('');
    try { await api(`/admin/reviews/${r._id}`, { method: 'DELETE' }); } catch (e) { setMessage(e.message); }
    reload();
  };
  if (!data) return <Loading error={error} />;
  const n = data.total;
  return (
    <>
      {message && <p className="notice bad">{message}</p>}
      <p className="muted list-count" role="status">{n ? `${n} review${n > 1 ? 's' : ''}` : 'No reviews yet.'}</p>
      {data.reviews.map((r) => <ReviewCard key={r._id} r={r} remove={remove} />)}
      <Pager data={data} onPage={setPage} />
    </>
  );
}

function DiscountCard({ c, toggle }) {
  return (
    <article className={`order-card product-card ${c.active ? '' : 'dim'}`}>
      <header>
        <div className="about">
          <div className="title"><h3>{c.code}</h3><span className={`pill ${c.active ? 'paid' : ''}`}>{c.active ? 'On' : 'Off'}</span></div>
          <small>{c.minSubtotal ? `On orders from ${rupees(c.minSubtotal)}` : 'On any order'}{c.maxDiscount ? ` · up to ${rupees(c.maxDiscount)} off` : ''}</small>
        </div>
        <div className="sum"><b>{c.type === 'percent' ? `${c.value}%` : rupees(c.value)} off</b><small>Used {c.usageLimit ? `${c.used} of ${c.usageLimit}` : c.used} {(c.usageLimit || c.used) === 1 ? 'time' : 'times'}</small></div>
      </header>
      <footer>
        {c.active ? <button className="link cancel" onClick={() => toggle(c)}>Turn off</button> : <button onClick={() => toggle(c)}>Turn on</button>}
      </footer>
    </article>
  );
}

function Discounts() {
  const { data, error, reload } = useLoad('/admin/coupons');
  const blank = { code: '', type: 'percent', value: '', minSubtotal: '', usageLimit: '' };
  const [form, setForm] = useState(null); // null shows the list
  const [problem, setProblem] = useState(null);
  const input = (k) => ({ value: form[k], error: problem?.details?.[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) });
  const create = async (e) => {
    e.preventDefault(); setProblem(null);
    const body = { code: form.code, type: form.type, value: Math.round(Number(form.value) * (form.type === 'flat' ? 100 : 1)),
      minSubtotal: Math.round(Number(form.minSubtotal) * 100), usageLimit: Number(form.usageLimit) };
    try { await api('/admin/coupons', { method: 'POST', body }); setForm(null); reload(); } catch (err) { setProblem(err); }
  };
  const toggle = async (c) => { await api(`/admin/coupons/${c._id}`, { method: 'PATCH', body: { active: !c.active } }); reload(); };
  const open = (f) => { setProblem(null); setForm(f); window.scrollTo(0, 0); };
  if (form) return (
    <form className="product-form" onSubmit={create} noValidate>
      <button type="button" className="link back" onClick={() => open(null)}>‹ All discount codes</button>
      <h2>Add a discount code</h2>
      <Field label="Code" placeholder="WELCOME10" {...input('code')} />
      <div className="pair">
        <Field label="Type" as="select" {...input('type')}><option value="percent">Percent off</option><option value="flat">Rupees off</option></Field>
        <Field label={form.type === 'percent' ? 'Percent off' : 'Amount off (₹)'} type="number" min="1" placeholder={form.type === 'percent' ? '10' : '200'} {...input('value')} />
      </div>
      <div className="pair">
        <Field label="Smallest order (₹, optional)" type="number" min="0" placeholder="Any order" {...input('minSubtotal')} />
        <Field label="How many times it can be used (optional)" type="number" min="0" placeholder="No limit" {...input('usageLimit')} />
      </div>
      {problem && <p className="notice bad" role="alert">{problem.message}</p>}
      <div className="row"><button className="primary">Add code</button><button type="button" onClick={() => open(null)}>Cancel</button></div>
    </form>
  );
  if (!data) return <Loading error={error} />;
  const n = data.coupons.length;
  return (
    <>
      <div className="row between"><p className="muted" role="status">{n ? `${n} discount code${n > 1 ? 's' : ''}` : 'No discount codes yet.'}</p><button className="primary" onClick={() => open(blank)}>Add discount code</button></div>
      {data.coupons.map((c) => <DiscountCard key={c._id} c={c} toggle={toggle} />)}
    </>
  );
}

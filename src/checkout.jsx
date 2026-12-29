import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, useStore, rupees, Field, useProducts, Loading } from './lib.jsx';
import { STATES } from './states.js';
import { sized } from './images.js';
import { Quantity } from './quantity.jsx';
import { payForOrder } from './pay.js';

// Totals shown anywhere in the cart come from this server quote.
function useQuote(cart, couponCode) {
  const [state, set] = useState({});
  const key = JSON.stringify([cart, couponCode]);
  useEffect(() => {
    if (!cart.length) return;
    let live = true;
    set((s) => ({ ...s, stale: true }));
    api('/cart/quote', { method: 'POST', body: { items: cart, couponCode: couponCode || undefined } })
      .then((quote) => live && set({ quote }), (error) => live && set({ error }));
    return () => { live = false; };
  }, [key]);
  return state;
}

const readCode = () => { try { return sessionStorage.getItem('coupon') || ''; } catch { return ''; } };
const saveCode = (c) => { try { sessionStorage.setItem('coupon', c); } catch {} };

function Totals({ quote }) {
  return (
    <dl className="totals">
      <dt>Subtotal</dt><dd>{rupees(quote.subtotal)}</dd>
      {quote.discount > 0 && <><dt>Discount ({quote.couponCode})</dt><dd>−{rupees(quote.discount)}</dd></>}
      <dt>Shipping</dt><dd>{quote.shipping ? rupees(quote.shipping) : 'Free'}</dd>
      <dt className="grand">Total</dt><dd className="grand">{rupees(quote.total)}</dd>
    </dl>
  );
}

export function Cart() {
  const { cart, cartReady, setQty, remove, clear, config } = useStore();
  const [code, setCode] = useState(readCode);
  const [input, setInput] = useState(code);
  const { quote, error, stale } = useQuote(cart, code);
  const catalogue = useProducts(cart.map((i) => i.productId));
  if (!cart.length && !cartReady) return <Loading />;
  if (!cart.length) return <p className="notice">Your cart is empty. <Link to="/">Browse products</Link></p>;
  const apply = (e) => { e.preventDefault(); const c = input.trim().toUpperCase(); setCode(c); saveCode(c); };
  const info = (id) => catalogue.data?.products.find((p) => p.id === id);
  return (
    <>
      <h1>Your cart</h1>
      <div className="split">
        <section>
          {cart.map((i) => {
            const p = info(i.productId);
            return (
              <div className="line cart-line" key={i.productId + i.size}>
                {p && <img src={sized(p.image, 112)} alt="" />}
                <div className="grow"><b>{p?.name || (catalogue.data ? 'Unavailable product' : '…')}</b><br />Size {i.size}{p && ` · ${rupees(p.price)}`}</div>
                <div className="line-tools">
                  <Quantity value={i.qty} name={p?.name} onChange={(qty) => setQty(i.productId, i.size, qty)} />
                  <button className="link" onClick={() => remove(i.productId, i.size)}>Remove</button>
                </div>
              </div>
            );
          })}
          <button className="link" onClick={clear}>Empty cart</button>
        </section>
        <aside className="panel">
          <form className="row" onSubmit={apply}>
            <input placeholder="Discount code" value={input} maxLength={30} onChange={(e) => setInput(e.target.value)} />
            <button>Apply</button>
          </form>
          {quote?.couponError && !error && <p className="err">{quote.couponError}</p>}
          {error ? <p className="notice bad">{error.message}</p> : quote && <Totals quote={quote} />}
          <p className="muted">Free shipping from {rupees(config.freeShippingFrom || 0)}</p>
          {!error && quote && !stale && <Link className="button primary" to="/checkout">Checkout</Link>}
        </aside>
      </div>
    </>
  );
}

const FIELDS = [['name', 'Full name', 'name'], ['email', 'Email', 'email'], ['phone', 'Mobile number', 'tel-national'],
  ['address', 'Address', 'street-address'], ['city', 'City', 'address-level2'], ['state', 'State', 'address-level1'], ['pincode', 'PIN code', 'postal-code']];

export function Checkout() {
  const { cart, cartReady, ordered, user, config } = useStore();
  const navigate = useNavigate();
  const code = readCode();
  const { quote, error } = useQuote(cart, code);
  const [form, setForm] = useState({ name: user.name, email: user.email, phone: '', address: '', city: '', state: '', pincode: '' });
  const [method, setMethod] = useState('cod');
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const idempotencyKey = useRef(crypto.randomUUID());
  const done = useRef(false);

  if (!cartReady) return <Loading />; // the account's own items may still be joining this list
  if (!cart.length && !done.current) return <p className="notice">Your cart is empty. <Link to="/">Browse products</Link></p>;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErrors({}); setMessage('');
    try {
      const { order } = await api('/orders', { method: 'POST', body: {
        items: cart, couponCode: quote.couponCode || undefined, customer: form, paymentMethod: method, idempotencyKey: idempotencyKey.current } });
      done.current = true; ordered(); saveCode('');
      let note = 'Order placed.';
      if (method === 'online') note = await payForOrder(order, config);
      navigate(`/orders/${order._id}`, { state: { note } });
    } catch (err) {
      setErrors(Object.fromEntries(Object.entries(err.details || {}).map(([k, v]) => [k.replace('customer.', ''), v])));
      setMessage(err.message); setBusy(false);
    }
  };

  return (
    <>
      <h1>Checkout</h1>
      <div className="split">
        <form id="checkout" className="panel formgrid" onSubmit={submit} noValidate>
          {FIELDS.map(([k, label, auto]) => (
            <Field key={k} label={label} autoComplete={auto} value={form[k]} error={errors[k]} as={k === 'state' ? 'select' : 'input'}
              onChange={(e) => setForm({ ...form, [k]: e.target.value })}>
              {k === 'state' ? <><option value="">Choose…</option>{Object.keys(STATES).map((s) => <option key={s}>{s}</option>)}</> : undefined}</Field>
          ))}
          <fieldset>
            <legend>Payment</legend>
            <label><input type="radio" checked={method === 'cod'} onChange={() => setMethod('cod')} /> Cash on delivery</label>
            <label><input type="radio" disabled={!config.payments} checked={method === 'online'} onChange={() => setMethod('online')} />{' '}
              Pay online with Razorpay (test mode){!config.payments && <span className="muted"> — not set up: add test keys</span>}</label>
          </fieldset>
        </form>
        <aside className="panel">
          {quote?.lines.map((l) => <p key={l.product + l.size} className="row between"><span>{l.name} ({l.size}) × {l.qty}</span><b>{rupees(l.lineTotal)}</b></p>)}
          {quote && <Totals quote={quote} />}
          {(message || error) && <p className="notice bad">{message || error.message}</p>}
          <button form="checkout" className="primary" disabled={busy || !quote || !!error}>{busy ? 'Placing order…' : 'Place order'}</button>
        </aside>
      </div>
    </>
  );
}

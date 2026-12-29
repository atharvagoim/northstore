import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api, useStore, useLoad, rupees, when, Status, Loading } from './lib.jsx';
import { Icon } from './icons.jsx';
import { sized } from './images.js';
import { payForOrder } from './pay.js';
import { estimate, day } from './delivery.js';
import { payBy } from './payment-window.js';

const STEPS = ['placed', 'confirmed', 'shipped', 'delivered'];
const date = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const GOOD = ['Order placed.', 'Payment received.', 'Order cancelled.'];

function Progress({ order }) {
  const now = STEPS.indexOf(order.status);
  return (
    <ol className="steps" aria-label="Order progress">
      {STEPS.map((step, i) => {
        const at = i <= now && order.timeline.find((t) => t.status === step)?.at;
        return <li key={step} className={i <= now ? 'done' : ''} aria-current={i === now ? 'step' : undefined}><b>{step}</b><small>{at ? date(at) : ' '}</small></li>;
      })}
    </ol>
  );
}

export function OrderPage() {
  const { id } = useParams();
  const { config } = useStore();
  const { data, error, reload } = useLoad(`/orders/${id}`);
  const [note, setNote] = useState(useLocation().state?.note);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!data) return <Loading error={error} />;
  const o = data.order, c = o.customer;
  const count = o.items.reduce((n, l) => n + l.qty, 0);
  const unpaid = o.paymentMethod === 'online' && o.paymentStatus === 'pending' && o.status !== 'cancelled';
  const sent = ['shipped', 'delivered'].includes(o.status); // the invoice is made when the order is sent
  const paper = sent ? 'invoice' : 'order summary';
  const arrives = !unpaid && !['delivered', 'cancelled'].includes(o.status) && estimate(c.pincode, new Date(o.createdAt));
  const tone = o.status === 'cancelled' ? 'is-bad' : unpaid ? 'is-waiting' : o.status === 'delivered' ? 'is-good' : 'is-moving';
  const cancel = async () => {
    if (!window.confirm('Cancel this order?')) return;
    setBusy(true); setFailed(false);
    try { await api(`/orders/${id}/cancel`, { method: 'POST' }); setNote('Order cancelled.'); } catch (e) { setNote(e.message); setFailed(true); }
    await reload(); setBusy(false);
  };
  const pay = async () => { setBusy(true); setFailed(false); setNote(await payForOrder(o, config)); await reload(); setBusy(false); };
  return (
    <div className="order">
      <Link className="back" to="/orders">‹ My orders</Link>
      <header className="order-head">
        <div>
          <h1>Order {o.orderNo}</h1>
          <p className="muted">Placed on {when(o.createdAt)} · {count} {count === 1 ? 'item' : 'items'}</p>
        </div>
        <div className="row">
          <Link className="button" to={`/orders/${id}/invoice`}>View {paper}</Link>
          <a className="button download" href={`/api/orders/${id}/invoice.pdf`} download><Icon name="download" />Download {paper}</a>
          {unpaid && config.payments && <button className="primary" disabled={busy} onClick={pay}>Pay {rupees(o.total)}</button>}
        </div>
      </header>
      {note && <p className={`notice ${failed ? 'bad' : GOOD.includes(note) ? 'good' : ''}`} role="status">{note}</p>}

      <section className={`panel order-status ${tone}`}>
        {o.status === 'cancelled' ? <><h2>This order was cancelled</h2><p className="muted">{o.timeline.findLast((t) => t.status === 'cancelled')?.note}</p></> : (
          <>
            {unpaid ? <><h2>Waiting for your payment</h2><p className="muted">Pay by {payBy(o).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}, or the order is cancelled automatically.</p></>
              : o.status === 'delivered' ? <h2>Delivered</h2>
                : arrives && arrives.to >= new Date(new Date().toDateString()) ? <h2>Estimated delivery {day(arrives.from)} – {day(arrives.to)}</h2> : <h2>Your order is {o.status}</h2>}
            <Progress order={o} />
          </>
        )}
      </section>

      <div className="split">
        <section className="panel">
          <h2>Items</h2>
          {o.items.map((l) => (
            <div className="order-item" key={l.product + l.size}>
              <Link to={`/product/${l.product}`} tabIndex={-1} aria-hidden="true"><img src={sized(l.image, 240)} alt="" /></Link>
              <div className="grow">
                <Link to={`/product/${l.product}`}><b>{l.name}</b></Link>
                <p>Size {l.size} · Quantity {l.qty}</p>
                {l.code && <p className="muted">{l.code}</p>}
              </div>
              <div className="order-price"><b>{rupees(l.lineTotal)}</b>{l.qty > 1 && <small className="muted">{rupees(l.price)} each</small>}</div>
            </div>
          ))}
        </section>
        <aside>
          <section className="panel">
            <h2>Summary</h2>
            <dl className="totals">
              <dt>Subtotal</dt><dd>{rupees(o.subtotal)}</dd>
              {o.discount > 0 && <><dt>Discount ({o.couponCode})</dt><dd className="green">−{rupees(o.discount)}</dd></>}
              <dt>Shipping</dt><dd className={o.shipping ? '' : 'green'}>{o.shipping ? rupees(o.shipping) : 'Free'}</dd>
              <dt className="grand">Total</dt><dd className="grand">{rupees(o.total)}</dd>
            </dl>
            <p className="row between order-pay"><span>{o.paymentMethod === 'cod' ? 'Cash on delivery' : 'Online payment (Razorpay)'}</span><Status value={o.paymentStatus} /></p>
          </section>
          <section className="panel">
            <h2>Delivery address</h2>
            <address><b>{c.name}</b><br />{c.address}<br />{c.city}, {c.state} {c.pincode}<br />{c.phone}</address>
          </section>
          <section className="panel details">
            <details><summary>Order history</summary>
              <ol className="timeline">
                {o.timeline.map((t, i) => <li key={i} className={t.status}><b>{t.status.replaceAll('_', ' ')}</b><br /><span className="muted">{when(t.at)}{t.note && <><br />{t.note}</>}</span></li>)}
              </ol>
            </details>
          </section>
          {o.status === 'placed' && <p className="order-cancel muted">Changed your mind? You can cancel until we confirm the order. <button className="link" disabled={busy} onClick={cancel}>Cancel order</button></p>}
        </aside>
      </div>
    </div>
  );
}

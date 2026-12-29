import { useParams } from 'react-router-dom';
import { useLoad, rupees, Loading } from './lib.jsx';
import { Icon } from './icons.jsx';

const PAID = { paid: 'Paid', pending: 'Payment due', refund_due: 'Refund due', refund_processing: 'Refund on its way', refunded: 'Refunded' };

const amount = (paise) => (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function TaxTable({ gst, order }) {
  const kinds = gst.withinState ? [['CGST', 'cgst'], ['SGST', 'sgst']] : [['IGST', 'igst']];
  const rows = [...gst.lines.map((l, i) => [`${order.items[i].name} (${order.items[i].size}) × ${order.items[i].qty}`, l]), ...(gst.shipping ? [['Shipping', gst.shipping]] : [])];
  return (
    <>
      <h3>Tax details</h3>
      <div className="scroll">
        <table>
          <thead><tr><th>Item</th><th>HSN</th><th>GST</th><th>Taxable value</th>{kinds.map(([name]) => <th key={name}>{name}</th>)}<th>Total</th></tr></thead>
          <tbody>
            {rows.map(([name, l], i) => <tr key={i}><td>{name}</td><td>{l.hsn || '-'}</td><td>{l.rate}%</td><td>{amount(l.taxable)}</td>{kinds.map(([k, key]) => <td key={k}>{amount(l[key])}</td>)}<td>{amount(l.paid)}</td></tr>)}
            <tr><td><b>Total</b></td><td /><td /><td><b>{amount(gst.taxable)}</b></td>{kinds.map(([k, key]) => <td key={k}><b>{amount(gst[key])}</b></td>)}<td><b>{amount(order.total)}</b></td></tr>
          </tbody>
        </table>
      </div>
      <p className="muted">Amounts are in rupees after discount. Place of supply: {gst.placeOfSupply}. Tax is not payable on reverse charge.</p>
    </>
  );
}

export function Invoice() {
  const { id } = useParams();
  const { data, error } = useLoad(`/orders/${id}/invoice`);
  if (!data) return <Loading error={error} />;
  const { order: o, seller, title, number, date, gst } = data, c = o.customer;
  const cancelled = o.status === 'cancelled';
  return (
    <>
      <div className="row no-print"><a className="button download" href={`/api/orders/${id}/invoice.pdf`} download><Icon name="download" />Download</a><button onClick={() => window.print()}>Print</button></div>
      <article className="panel invoice">
        <div className="invoice-band"><img src="/img/logo-bold.png" alt="Northstore" width="780" height="202" /><h1>{title}</h1></div>
        <div className="row between top">
          <div><b>{seller.name}</b><p>{seller.address}{seller.email && <><br />{seller.email}</>}{seller.gstin && <><br />GSTIN: {seller.gstin}</>}</p></div>
          <div className="right"><p>{number}{number !== o.orderNo && <><br />Order {o.orderNo}</>}<br />{new Date(date).toLocaleDateString('en-IN', { dateStyle: 'long' })}</p></div>
        </div>
        {o.sample && <p className="notice bad">Sample invoice. This is not a real sale.</p>}
        {cancelled && <p className="notice bad">This order was cancelled.</p>}
        <h3>Bill to</h3>
        <p>{c.name}<br />{c.address}<br />{c.city}, {c.state} {c.pincode}<br />{c.phone}<br />{c.email}</p>
        <div className="scroll">
          <table>
            <thead><tr><th>Item</th><th>Size</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead>
            <tbody>{o.items.map((l) => <tr key={l.product + l.size}><td>{l.name}{l.code && <><br /><span className="muted">{l.code}</span></>}</td><td>{l.size}</td><td>{l.qty}</td><td>{rupees(l.price)}</td><td>{rupees(l.lineTotal)}</td></tr>)}</tbody>
          </table>
        </div>
        <dl className="totals">
          <dt>Subtotal</dt><dd>{rupees(o.subtotal)}</dd>
          {o.discount > 0 && <><dt>Discount ({o.couponCode})</dt><dd className="green">−{rupees(o.discount)}</dd></>}
          <dt>Shipping</dt><dd className={o.shipping ? '' : 'green'}>{o.shipping ? rupees(o.shipping) : 'Free'}</dd>
          <dt className="grand">Total</dt><dd className="grand">{rupees(o.total)}</dd>
        </dl>
        <p>{o.paymentMethod === 'cod' ? 'Cash on delivery' : 'Online payment'} · <b>{cancelled && o.paymentStatus === 'pending' ? 'Nothing to pay' : PAID[o.paymentStatus]}</b></p>
        {gst ? <TaxTable gst={gst} order={o} /> : <p className="muted">Prices include all taxes.</p>}
      </article>
    </>
  );
}

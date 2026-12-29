import { Link } from 'react-router-dom';
import { useLoad, rupees, when, Status, Loading } from './lib.jsx';
import { Donut, DailySales } from './charts.jsx';
import { sized } from './images.js';

// The four stages an order goes through get darker as it moves along; cancelled is grey.
const STAGES = [['placed', 'Placed', '#6aabf1'], ['confirmed', 'Confirmed', '#338ced'], ['shipped', 'Shipped', '#1b64be'], ['delivered', 'Delivered', '#0e3d7e'], ['cancelled', 'Cancelled', '#a3a3a3']];

export function Overview({ open }) {
  const { data, error } = useLoad('/admin/summary');
  if (!data) return <Loading error={error} />;
  const parts = STAGES.map(([key, name, color]) => ({ name, color, value: data.byStatus[key] || 0 }));
  const count = parts.reduce((n, p) => n + p.value, 0);
  const month = data.sales.reduce((n, s) => n + s.total, 0);
  return (
    <div className="overview">
      <dl className="tiles">
        {[['Money received', rupees(data.revenue)], ['Orders', count], ['Ready to ship', data.toShip], ['Low on stock', data.lowStock.length]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <section className="wide">
        <div className="section-head"><h2>Sales, last {data.sales.length} days</h2><b>{rupees(month)}</b></div>
        <DailySales sales={data.sales} />
      </section>
      <section>
        <div className="section-head"><h2>Orders by status</h2></div>
        {count ? <Donut parts={parts} label={count === 1 ? 'order' : 'orders'} /> : <p className="chart-empty muted">No orders yet.</p>}
      </section>
      <section className="wide">
        <div className="section-head"><h2>Latest orders</h2><button className="link" onClick={() => open('Orders')}>See all</button></div>
        {!data.recent.length && <p className="muted">No orders yet.</p>}
        {data.recent.map((o) => (
          <Link className="entry" key={o._id} to={`/orders/${o._id}/invoice`} aria-label={`Invoice for ${o.orderNo}`}>
            <span className="grow"><b>{o.customer.name}</b><small>{o.orderNo} · {when(o.createdAt)}</small></span><Status value={o.status} /><b className="amount">{rupees(o.total)}</b>
          </Link>
        ))}
      </section>
      <section>
        <div className="section-head"><h2>Best sellers</h2></div>
        {!data.bestSellers.length && <p className="muted">Nothing sold yet.</p>}
        {data.bestSellers.map((p) => <div className="entry" key={p._id}><img src={sized(p.image, 112)} alt="" /><span className="grow">{p.name}</span><b>{p.qty} sold</b></div>)}
      </section>
      <section className="full">
        <div className="section-head"><h2>Low on stock</h2>{data.lowStock.length > 0 && <button className="link" onClick={() => open('Products')}>Update stock</button>}</div>
        {!data.lowStock.length && <p className="muted">Everything is well stocked.</p>}
        {data.lowStock.map((p) => <div className="entry" key={p._id}><img src={sized(p.image, 112)} alt="" /><span className="grow">{p.name}</span><span className="left">{p.sizes.filter((v) => v.stock <= p.lowStockAt).map((v) => <span key={v.size} className={v.stock ? '' : 'none'}>{v.size}: {v.stock || 'sold out'}</span>)}</span></div>)}
      </section>
    </div>
  );
}

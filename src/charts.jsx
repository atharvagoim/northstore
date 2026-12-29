import { useState } from 'react';
import { rupees } from './lib.jsx';

// One ring split into parts. Pointing at a part, or its row in the list, shows it in the middle.
export function Donut({ parts, label }) {
  const [on, setOn] = useState(null);
  const total = parts.reduce((n, p) => n + p.value, 0);
  const share = (p) => { const v = (p.value / total) * 100; return v > 0 && v < 1 ? '<1%' : `${Math.round(v)}%`; };
  const shown = parts.filter((p) => p.value > 0);
  const gap = shown.length > 1 ? 1.1 : 0; // in hundredths of the ring
  let start = 0;
  const middle = parts.find((p) => p.name === on);
  return (
    <div className="donut">
      <div className="ring">
        <svg viewBox="0 0 120 120" role="img" aria-label={`${label}: ${shown.map((p) => `${p.name} ${p.value}`).join(', ')}`}>
          {shown.map((p) => {
            const size = (p.value / total) * 100, from = start;
            start += size;
            return <circle key={p.name} cx="60" cy="60" r="49" pathLength="100" stroke={p.color} className={on && on !== p.name ? 'dim' : ''}
              strokeDasharray={`${Math.max(size - gap, 0.6)} 100`} strokeDashoffset={-(from + gap / 2)} onPointerEnter={() => setOn(p.name)} onPointerLeave={() => setOn(null)} />;
          })}
        </svg>
        <div className="middle"><b>{middle ? middle.value : total}</b><span>{middle ? `${middle.name} · ${share(middle)}` : label}</span></div>
      </div>
      <ul>
        {parts.map((p) => (
          <li key={p.name} className={on && on !== p.name ? 'dim' : ''} onPointerEnter={() => p.value && setOn(p.name)} onPointerLeave={() => setOn(null)}>
            <i style={{ background: p.color }} /><span>{p.name}</span><b>{p.value}</b><small>{share(p)}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

const date = (day, options) => new Date(`${day}T12:00:00+05:30`).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', ...options });
const short = (day) => date(day, { day: 'numeric', month: 'short' });
// The top of the scale: the next 1, 2, 4 or 10 times a power of ten, so that half of it is also a round number.
const top = (max) => { const unit = 10 ** Math.floor(Math.log10(max)); return [1, 2, 4, 10].find((n) => n * unit >= max) * unit; };
const axis = (paise) => { const r = paise / 100; return r >= 1e5 ? `₹${r / 1e5}L` : r >= 1e4 ? `₹${r / 1e3}K` : rupees(paise); };

// One column a day. Pointing at a day shows its figures above it; the table holds them all.
export function DailySales({ sales }) {
  const [on, setOn] = useState(null);
  const max = Math.max(...sales.map((s) => s.total));
  if (!max) return <p className="chart-empty muted">No sales in the last {sales.length} days. They will appear here as orders are paid.</p>;
  const scale = top(max);
  const orders = (n) => `${n} order${n === 1 ? '' : 's'}`;
  return (
    <>
      <div className="columns" aria-hidden="true" onPointerLeave={() => setOn(null)}>
        <div className="scale">{[scale, scale / 2, 0].map((v) => <span key={v}>{axis(v)}</span>)}</div>
        <div className="plot">
          {sales.map((s, i) => (
            <div key={s.day} className={`day ${on === i ? 'on' : ''}`} onPointerEnter={() => setOn(i)} onPointerDown={() => setOn(i)}>
              {s.total > 0 && <i style={{ height: `${Math.max((s.total / scale) * 100, 1)}%`, animationDelay: `${i * 12}ms` }} />}
            </div>
          ))}
          {on !== null && <div className="tip" style={{ left: `${Math.min(Math.max(((on + 0.5) / sales.length) * 100, 14), 86)}%` }}><b>{rupees(sales[on].total)}</b><span>{date(sales[on].day, { weekday: 'short', day: 'numeric', month: 'short' })} · {orders(sales[on].orders)}</span></div>}
        </div>
        <div className="dates"><span>{short(sales[0].day)}</span><span>{short(sales[Math.floor(sales.length / 2)].day)}</span><span>{short(sales.at(-1).day)}</span></div>
      </div>
      <details className="chart-table"><summary>View as a table</summary>
        <table><thead><tr><th>Day</th><th>Orders</th><th>Received</th></tr></thead>
          <tbody>{sales.filter((s) => s.orders).reverse().map((s) => <tr key={s.day}><td>{short(s.day)}</td><td>{s.orders}</td><td>{rupees(s.total)}</td></tr>)}</tbody></table>
      </details>
    </>
  );
}

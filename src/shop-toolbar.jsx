import { useEffect, useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import { SIZES } from './lib.jsx';
import { closeSoftly } from './motion.js';

const MenuButton = ({ icon, label, badge, ...props }) => (
  <button className="menu-button" {...props}><Icon name={icon} /><span>{label}</span>{badge > 0 && <b aria-label={`${badge} on`}>{badge}</b>}</button>
);

// Slides in from the left. The browser's modal dialog handles Escape and keeps keyboard focus inside.
function Drawer({ icon, label, badge, footer, children }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef(null);
  useEffect(() => { if (open) { dialog.current.showModal(); dialog.current.firstChild.focus(); } }, [open]);
  const close = () => closeSoftly(dialog.current, 'translateX(-100%)');
  return (
    <div className="menu">
      <MenuButton icon={icon} label={label} badge={badge} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} />
      {open && (
        <dialog ref={dialog} className="drawer" aria-label={label} onClose={() => setOpen(false)} onClick={(e) => e.target === dialog.current && close()}>
          <div className="drawer-inside" tabIndex={-1}>
            <div className="drawer-head"><h2>{label}</h2><button className="icon" aria-label="Close" onClick={close}><Icon name="close" /></button></div>
            <div className="drawer-body">{children}</div>
            <div className="drawer-end">{footer(close)}</div>
          </div>
        </dialog>
      )}
    </div>
  );
}

function Menu({ icon, label, children }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e) => { if (!box.current.contains(e.target)) setOpen(false); };
    const escape = (e) => { if (e.key === 'Escape') { setOpen(false); box.current.querySelector('button').focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  return (
    <div className="menu" ref={box}>
      <MenuButton icon={icon} label={label} aria-expanded={open} onClick={() => setOpen(!open)} />
      {open && <div className="menu-panel" role="group" aria-label={label}>{children(() => setOpen(false))}</div>}
    </div>
  );
}
const Option = ({ on, ...props }) => <button className="option" aria-pressed={on} {...props} />;

const STEP = 50;
// Two handles on one track. A handle at the very end means no limit on that side.
function PriceSlider({ range: { min: lo, max: hi }, price, onChange }) {
  const within = (v) => Math.min(hi, Math.max(lo, v));
  const from = Math.min(within(+price.min || lo), hi - STEP);
  const to = Math.max(within(+price.max || hi), from + STEP);
  const at = (v) => `${((v - lo) / (hi - lo)) * 100}%`;
  const props = { type: 'range', min: lo, max: hi, step: STEP };
  return (
    <div className="slider">
      <div className="slider-track"><i style={{ left: at(from), right: `calc(100% - ${at(to)})` }} /></div>
      <input {...props} value={from} style={{ zIndex: from > (lo + hi) / 2 ? 2 : 1 }} aria-label="Lowest price" aria-valuetext={`₹${from}`}
        onChange={(e) => { const v = Math.min(+e.target.value, to - STEP); onChange('min', v <= lo ? '' : String(v)); }} />
      <input {...props} value={to} style={{ zIndex: 1 }} aria-label="Highest price" aria-valuetext={`₹${to}`}
        onChange={(e) => { const v = Math.max(+e.target.value, from + STEP); onChange('max', v >= hi ? '' : String(v)); }} />
    </div>
  );
}

// Filters on the left, sorting on the right.
export function ShopToolbar({ params, data, setAll }) {
  const get = (k) => params.get(k) || '';
  const [q, category, sort, min, max] = ['q', 'category', 'sort', 'min', 'max'].map(get);
  const sale = get('sale') === '1';
  const chosen = get('size').split(',').filter(Boolean);
  const sizesFor = (c) => SIZES[c] || Object.values(SIZES).flat();

  // Typed prices are applied after a short pause, so the list does not reload on every key.
  const [typed, setTyped] = useState(null);
  const latest = useRef(setAll);
  latest.current = setAll;
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const price = typed || { min, max };
  const wrongWay = Boolean(price.min && price.max && +price.min > +price.max);
  const range = data?.priceRange;
  const type = (k) => (e) => changePrice(k, e.target.value.replace(/\D/g, '').slice(0, 6));
  const changePrice = (k, value) => {
    const next = { ...price, [k]: value };
    setTyped(next);
    clearTimeout(timer.current);
    if (next.min && next.max && +next.min > +next.max) return;
    timer.current = setTimeout(() => { latest.current(next); setTyped(null); }, 500);
  };
  const clear = () => { clearTimeout(timer.current); setTyped(null); setAll({ category: '', sale: '', size: '', min: '', max: '' }); };
  const pickCategory = (c) => setAll({ category: c, size: chosen.filter((s) => sizesFor(c).includes(s)).join(',') });
  const pickSize = (s) => setAll({ size: (chosen.includes(s) ? chosen.filter((x) => x !== s) : [...chosen, s]).join(',') });

  const sorts = [...(q ? [['', 'Best match'], ['new', 'Newest']] : [['', 'Newest']]), ['price_asc', 'Price: low to high'], ['price_desc', 'Price: high to low']];
  const current = !q && sort === 'new' ? '' : sort;
  const count = (category ? 1 : 0) + (sale ? 1 : 0) + chosen.length + (min || max ? 1 : 0);
  const total = data?.products.length;
  return (
    <div className="shop-toolbar" id="products">
      <Drawer icon="filter" label="Filters" badge={count} footer={(close) => (
        <>
          <button className="link" disabled={!count && !typed} onClick={clear}>Clear filters</button>
          <button className="primary" onClick={close}>{total === undefined ? 'Done' : `Show ${total} ${total === 1 ? 'item' : 'items'}`}</button>
        </>
      )}>
          <h2>Category</h2>
          {['', ...(data?.categories || [])].map((c) => <Option key={c} on={c === category} onClick={() => pickCategory(c)}>{c || 'All'}</Option>)}
          <h2>Size</h2>
          <div className="size-options">
            {sizesFor(category).map((s) => <button key={s} aria-pressed={chosen.includes(s)} aria-label={`Size ${s}`} onClick={() => pickSize(s)}>{s}</button>)}
          </div>
          <h2>Price</h2>
          {range && range.max - range.min > STEP && <PriceSlider range={range} price={price} onChange={changePrice} />}
          <div className="price-range">
            <label>₹ <input inputMode="numeric" placeholder={range ? String(range.min) : 'Min'} aria-label="Lowest price in rupees" value={price.min} onChange={type('min')} aria-invalid={wrongWay} /></label>
            <span>to</span>
            <label>₹ <input inputMode="numeric" placeholder={range ? String(range.max) : 'Max'} aria-label="Highest price in rupees" value={price.max} onChange={type('max')} aria-invalid={wrongWay} /></label>
          </div>
          {wrongWay && <p className="err" role="alert">The lowest price is above the highest.</p>}
          {(data?.hasSale || sale) && <><h2>Offers</h2><Option on={sale} onClick={() => setAll({ sale: sale ? '' : '1' })}>On sale</Option></>}
      </Drawer>
      <span className="muted" aria-live="polite">{total !== undefined && `${total} ${total === 1 ? 'item' : 'items'}`}</span>
      <Menu icon="sort" label="Sort by">{(close) => sorts.map(([v, name]) => (
        <Option key={v} on={v === current} onClick={() => { setAll({ sort: v }); close(); }}>{name}</Option>
      ))}</Menu>
    </div>
  );
}

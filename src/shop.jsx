import { useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api, useLoad, useStore, rupees, Price, SaleTag, Loading } from './lib.jsx';
import { FavouriteButton } from './favourites.jsx';
import { Banner } from './banner.jsx';
import { Taglines } from './taglines.jsx';
import { ShareButton } from './share.jsx';
import { ShopToolbar } from './shop-toolbar.jsx';
import { Reviews } from './reviews.jsx';
import { Purchase } from './purchase.jsx';
import { QuickView } from './quick-view.jsx';
import { Gallery } from './gallery.jsx';
import { sized } from './images.js';
import { estimate, day } from './delivery.js';

const Stock = ({ p }) => !p.inStock ? <span className="stock out">Sold out</span> : null;

export const ProductCard = ({ p }) => (
  <div className="card">
    <Link to={`/product/${p.id}`}>
      <span className="card-picture"><img src={sized(p.image, 600)} alt={p.name} /></span><SaleTag p={p} />
      <div><small>{p.category}</small><h3>{p.name}</h3><Price p={p} tagged /> <Stock p={p} /></div>
    </Link>
    <FavouriteButton product={p} />
    <QuickView product={p} />
  </div>
);

// Adds the next page below the products already shown.
function useMore(query, data) {
  const [more, setMore] = useState({ list: [], page: 1 });
  const now = more.query === query ? more : { query, list: [], page: 1 };
  const latest = useRef(query);
  latest.current = query;
  const load = async () => {
    setMore({ ...now, busy: true, error: null });
    const next = await api(`/products?${new URLSearchParams([...new URLSearchParams(query), ['page', now.page + 1]])}`).catch((error) => ({ error }));
    if (latest.current !== query) return; // the filters changed meanwhile
    setMore(next.error ? { ...now, error: next.error } : { query, list: [...now.list, ...next.products], page: next.page });
  };
  const shown = new Map([...(data?.products || []), ...now.list].map((p) => [p.id, p]));
  return { products: [...shown.values()], left: Boolean(data && now.page < data.pages), busy: now.busy, error: now.error, load };
}

export function Shop() {
  const [params, setParams] = useSearchParams();
  const setAll = (changes) => setParams((p) => { for (const [k, v] of Object.entries(changes)) v ? p.set(k, v) : p.delete(k); return p; }, { replace: true });
  const set = (k, v) => setAll({ [k]: v });
  const q = params.get('q') || '';
  const { data, error } = useLoad(`/products?${params}`);
  const more = useMore(String(params), data);
  const active = params.get('category') || '';
  const sale = params.get('sale') === '1';
  const title = [q && `Results for "${q}"`, sale && 'Sale', active].filter(Boolean).join(' · ');
  return (
    <>
      {!params.size && <><Banner /><Taglines /></>}
      {title ? <h1>{title}</h1> : <h1 className="hidden-title">Men's tops and bottoms</h1>}
      {q && data?.corrected && <p className="corrected">No exact match, so these are results for <b>{data.corrected}</b>.</p>}
      {q && <p className="clear-search"><button className="link" onClick={() => set('q', '')}>Clear search</button></p>}
      <ShopToolbar params={params} data={data} setAll={setAll} />
      {!data ? <Loading error={error} /> : !data.products.length ? <p className="notice">{['category', 'sale', 'size', 'min', 'max'].some((k) => params.get(k)) ? 'No products match your filters. Try removing one.' : 'No products match your search.'}</p> : (
        <>
          <div className="grid">
            {more.products.map((p) => <ProductCard key={p.id} p={p} />)}
          </div>
          {more.error && <p className="notice bad">{more.error.message}</p>}
          {more.left && <p className="load-more"><button onClick={more.load} disabled={more.busy}>{more.busy ? 'Loading…' : 'Load more'}</button></p>}
        </>
      )}
    </>
  );
}

const savedPin = () => { try { return localStorage.getItem('pin') || ''; } catch { return ''; } };

function Delivery() {
  const [pin, setPin] = useState(savedPin);
  const e = estimate(pin);
  const change = (ev) => {
    const v = ev.target.value.replace(/\D/g, '').slice(0, 6);
    setPin(v);
    if (estimate(v)) try { localStorage.setItem('pin', v); } catch {}
  };
  return (
    <div className="delivery">
      <label htmlFor="pin"><b>Delivery estimate</b></label>
      <input id="pin" inputMode="numeric" autoComplete="postal-code" placeholder="Enter PIN code" value={pin} onChange={change} />
      <div aria-live="polite">
        {e ? <b className="arrives">Arrives {day(e.from)} – {day(e.to)}</b>
          : pin.length === 6 ? <span className="err">We don't recognise that PIN code. Please check it.</span> : null}
      </div>
    </div>
  );
}

export function ProductPage() {
  const { id } = useParams();
  const { data, error } = useLoad(`/products/${id}`);
  const { config } = useStore();
  if (!data) return <Loading error={error} />;
  const p = data.product;
  return (
    <>
    <div className="product">
      <Gallery key={p.id} images={p.images} name={p.name} />
      <div>
        <div className="product-head"><div><small>{p.category}</small><h1>{p.name}</h1></div><div className="product-icons"><FavouriteButton product={p} /><ShareButton key={p.id} product={p} /></div></div>
        <p className="price"><Price p={p} /> <Stock p={p} /></p>
        {p.mrp && <p className="saving">You save {rupees(p.mrp - p.price)}</p>}
        <p className="muted">Inclusive of all taxes.{config.freeShippingFrom && (p.price >= config.freeShippingFrom ? ' Free shipping.' : ` Free shipping on orders from ${rupees(config.freeShippingFrom)}.`)}</p>
        <Purchase key={p.id} p={p} />
        <section className="details">
          <details><summary>Description</summary><p>{p.description}</p></details>
          {p.code && <details><summary>Product code</summary><p>{p.code}</p></details>}
        </section>
        {p.inStock && <Delivery />}
        <Reviews key={id} productId={id} />
      </div>
    </div>
    {data.recommended.length > 0 && (
      <section className="recommended" aria-labelledby="recommended">
        <h2 id="recommended">You may also like</h2>
        <div className="grid">{data.recommended.map((r) => <ProductCard key={r.id} p={r} />)}</div>
      </section>
    )}
    </>
  );
}

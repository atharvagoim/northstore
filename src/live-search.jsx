import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, useLoad, Price } from './lib.jsx';
import { sized } from './images.js';

const SHOWN = 6;

// Words to try: how the shop's own product names end ("Classic Crew Tee" gives Tee), most common first.
// They come from the catalogue, so each one finds something.
function wordsToTry(products) {
  const counts = new Map();
  for (const p of products) { const word = p.name.trim().split(/\s+/).at(-1); counts.set(word, (counts.get(word) || 0) + 1); }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([word]) => word);
}

const Products = ({ list }) => (
  <div className="suggestions">
    {list.map((p) => (
      <Link key={p.id} to={`/product/${p.id}`}><img src={sized(p.image, 160)} alt="" /><span>{p.name}<br /><Price p={p} />{!p.inStock && <span className="stock out"> Sold out</span>}</span></Link>
    ))}
  </div>
);

// Suggests words and new products before anything is typed, then matching products while typing. Enter, or "See all", opens the full results in the shop.
export function LiveSearch({ initial, onClose }) {
  const navigate = useNavigate();
  const [text, setText] = useState(initial);
  const [result, setResult] = useState(null); // { q, products } or { q, error }
  const q = text.trim();
  const input = useRef(null);
  const { data: shop } = useLoad('/products'); // newest first
  useEffect(() => {
    if (!q) return;
    let live = true; // ignores answers that arrive after the text has changed
    const t = setTimeout(() => api(`/products?${new URLSearchParams({ q })}`)
      .then((d) => live && setResult({ q, products: d.products, total: d.total, corrected: d.corrected }), (e) => live && setResult({ q, error: e.message })), 250);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  const all = `/?${new URLSearchParams({ q })}`;
  const submit = (e) => { e.preventDefault(); onClose(); navigate(q ? all : '/'); };
  const products = q && result?.products;
  return (
    <div className="search-panel" onClick={(e) => e.target.closest('a') && onClose()}>
      <form role="search" onSubmit={submit}>
        <input ref={input} type="search" autoFocus maxLength={60} value={text} onChange={(e) => setText(e.target.value)} placeholder="Search name or code" aria-label="Search by name or product code" autoComplete="off" />
        <button className="primary">Search</button>
      </form>
      <p className="muted" role="status">
        {!q ? '' : !result ? 'Searching…' : result.error ? result.error
          : !products.length ? `No products match "${result.q}".` : `${result.total} product${result.total > 1 ? 's' : ''} found${result.corrected ? ` for "${result.corrected}"` : ''}`}
      </p>
      {shop?.products.length > 0 && (!q || products?.length === 0) && (
        <>
          <h2>Try searching for</h2>
          <div className="search-words">{wordsToTry(shop.products).map((word) => <button type="button" key={word} onClick={() => { setText(word); input.current.focus(); }}>{word}</button>)}</div>
          {!q && <><h2>New in</h2><Products list={shop.products.filter((p) => p.inStock).slice(0, SHOWN)} /></>}
        </>
      )}
      {products?.length > 0 && (
        <>
          <Products list={products.slice(0, SHOWN)} />
          {result.total > SHOWN && <Link className="button" to={all}>See all {result.total} products</Link>}
        </>
      )}
    </div>
  );
}

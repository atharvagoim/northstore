import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useFavourites } from './use-favourites.js';
import { useCart } from './use-cart.js';

export const rupees = (paise) => '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 });
// Shows the selling price, plus the original price and percentage off when there is an offer.
const percentOff = (p) => (p.mrp > p.price ? Math.floor((1 - p.price / p.mrp) * 100) : 0);
export const SaleTag = ({ p }) => (percentOff(p) > 0 ? <span className="sale-tag">{percentOff(p)}% off</span> : null); // sits on the picture
export function Price({ p, tagged }) { // tagged: the percentage is already on the picture
  if (!(p.mrp > p.price)) return <b>{rupees(p.price)}</b>;
  const off = tagged ? 0 : percentOff(p);
  return <><b className="now">{rupees(p.price)}</b> <s className="mrp" aria-label={`Original price ${rupees(p.mrp)}`}>{rupees(p.mrp)}</s>{off > 0 && <> <span className="off">{off}% off</span></>}</>;
}
export const when = (d) => new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + path, {
    method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Request failed'), { status: res.status, details: data.details });
  return data;
}

export function useLoad(path) {
  const [state, set] = useState({ loading: true });
  const reload = useCallback(() => path && api(path).then((data) => set({ data }), (error) => set({ error })), [path]);
  useEffect(() => { if (!path) return; let live = true; api(path).then((data) => live && set({ data }), (error) => live && set({ error })); return () => { live = false; }; }, [path]);
  return { ...state, reload };
}

const Store = createContext();
export const useStore = () => useContext(Store);

export function StoreProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = still loading
  const { favourites, toggleFavourite } = useFavourites(user, api);
  const cart = useCart(user, api);
  const [config, setConfig] = useState({ payments: false });
  const reloadConfig = () => api('/config').then(setConfig, () => {});
  useEffect(() => {
    api('/auth/me').then((d) => setUser(d.user), () => setUser(null));
    reloadConfig();
  }, []);
  return <Store.Provider value={{ ...cart, favourites, toggleFavourite, user, setUser, config, reloadConfig }}>{children}</Store.Provider>;
}

// Keep in step with server/sizes.js; the server is what enforces it.
export const SIZES = { Tops: ['S', 'M', 'L', 'XL', 'XXL'], Bottoms: ['30', '32', '34', '36', '38'] };

export function Field({ label, error, as: As = 'input', children, ...props }) {
  return (
    <label className="field">
      <span>{label}</span>
      <As {...props} aria-invalid={!!error}>{children}</As>
      {error && <small className="err">{error}</small>}
    </label>
  );
}
export const Status = ({ value }) => <span className={`pill ${value}`}>{value.replace('_', ' ')}</span>;
// Previous and next for lists that come a page at a time. Hidden when there is only one page.
export function Pager({ data, onPage, stay }) { // stay: do not jump to the top
  if (!data || data.pages < 2) return null;
  const go = (page) => { onPage(page); if (!stay) window.scrollTo(0, 0); };
  return (
    <nav className="pager" aria-label="Pages">
      <button type="button" disabled={data.page <= 1} onClick={() => go(data.page - 1)}>Previous</button>
      <span className="muted">Page {data.page} of {data.pages}</span>
      <button type="button" disabled={data.page >= data.pages} onClick={() => go(data.page + 1)}>Next</button>
    </nav>
  );
}
// Loads just the products with these IDs, for the cart and favourites.
export const useProducts = (ids) => useLoad(ids.length ? `/products?ids=${[...new Set(ids)].sort().join(',')}` : null);
export const Loading = ({ error }) => <p className={error ? 'notice bad' : 'muted'}>{error ? error.message : 'Loading…'}</p>;

import { useEffect, useRef, useState } from 'react';

const KEY = 'cart';
const ok = (i) => /^[a-f0-9]{24}$/i.test(i?.productId) && typeof i.size === 'string' && i.size && i.size.length <= 4 && Number.isInteger(i.qty) && i.qty >= 1 && i.qty <= 10;
const read = () => { try { return (JSON.parse(localStorage.getItem(KEY)) || []).filter(ok).slice(0, 30); } catch { return []; } };
const write = (cart) => { try { cart.length ? localStorage.setItem(KEY, JSON.stringify(cart)) : localStorage.removeItem(KEY); } catch {} };
const same = (a, id, size) => a.productId === id && a.size === size;

// Visitors: product IDs, sizes and quantities kept in this browser. Signed-in customers: kept in their account.
// Prices never come from here. `user` is undefined while loading and null when signed out.
export function useCart(user, api) {
  const [cart, setCart] = useState(read);
  const [loadedFor, setLoadedFor] = useState(null);
  const session = useRef(null);
  const who = user === undefined ? undefined : user?.id ?? null;

  // Account requests run one at a time, in order. The server's answer is shown once nothing newer is waiting.
  const send = (path, options) => {
    const s = session.current;
    const live = () => session.current === s;
    s.waiting += 1;
    s.queue = s.queue.then(async () => {
      if (!live()) return false; // signed out, or another account
      try {
        if (!s.merged) { // if this fails the browser copy stays, and the next change tries again
          s.saved = (await api('/cart/merge', { method: 'POST', body: { items: read() } })).cart;
          s.merged = true;
          if (live()) write([]);
        }
        if (path !== undefined && live()) s.saved = (await api('/cart' + path, options)).cart;
        return true;
      } catch {
        if (s.merged && live()) await api('/cart').then((d) => { s.saved = d.cart; }, () => {});
        return false;
      }
    }).then((done) => {
      s.waiting -= 1;
      if (live() && !s.waiting) { setCart(s.saved); setLoadedFor(s.who); }
      return done;
    });
    return s.queue;
  };

  useEffect(() => {
    if (who === undefined) return;
    if (who === null) {
      if (session.current) { setCart([]); write([]); setLoadedFor(null); } // do not leave it behind on a shared device
      session.current = null;
      return;
    }
    session.current = { who, queue: Promise.resolve(), waiting: 0, merged: false, saved: read() };
    send();
    const refresh = () => send(''); // picks up changes made on another device
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [who]);

  // Shows the change at once. Resolves to false if it could not be saved.
  const change = (next, path, options) => {
    setCart(next);
    if (session.current) return send(path, options);
    write(next(read()));
    return Promise.resolve(true);
  };
  const line = (id, size) => `/items/${id}/${encodeURIComponent(size)}`;
  return {
    cart,
    cartReady: who === null || (who !== undefined && loadedFor === who),
    add: (productId, size, qty = 1) => change((c) => (c.some((i) => same(i, productId, size))
      ? c.map((i) => (same(i, productId, size) ? { ...i, qty: Math.min(10, i.qty + qty) } : i))
      : [...c, { productId, size, qty }]), '/items', { method: 'POST', body: { productId, size, qty } }),
    setQty: (id, size, qty) => change((c) => c.map((i) => (same(i, id, size) ? { ...i, qty } : i)), line(id, size), { method: 'PUT', body: { qty } }),
    remove: (id, size) => change((c) => c.filter((i) => !same(i, id, size)), line(id, size), { method: 'DELETE' }),
    clear: () => change(() => [], '', { method: 'DELETE' }),
    ordered: () => change(() => [], ''), // the server has already removed what was ordered
  };
}

import { useEffect, useRef, useState } from 'react';

const KEY = 'favourites';
const read = () => { try { return (JSON.parse(localStorage.getItem(KEY)) || []).filter((id) => /^[a-f0-9]{24}$/i.test(id)).slice(0, 200); } catch { return []; } };
const write = (ids) => { try { ids.length ? localStorage.setItem(KEY, JSON.stringify(ids)) : localStorage.removeItem(KEY); } catch {} };
const change = (ids, id, save) => (save ? (ids.includes(id) ? ids : [id, ...ids]) : ids.filter((x) => x !== id));

// Visitors: product IDs kept in this browser. Signed-in customers: kept in their account.
// `user` is undefined while loading and null when signed out.
export function useFavourites(user, api) {
  const [favourites, setFavourites] = useState(read);
  const synced = useRef(Promise.resolve());
  const wasSignedIn = useRef(false);
  const who = user === undefined ? undefined : user?.id ?? null;

  useEffect(() => {
    if (who === undefined) return;
    if (who === null) {
      if (wasSignedIn.current) setFavourites([]); // do not leave them behind on a shared device
      wasSignedIn.current = false;
      return;
    }
    wasSignedIn.current = true;
    let live = true;
    synced.current = api('/favourites/merge', { method: 'POST', body: { ids: read() } })
      .then((d) => { write([]); if (live) setFavourites(d.favourites); }, () => {}); // on failure the browser copy stays for next time
    return () => { live = false; };
  }, [who]);

  const toggleFavourite = async (id) => {
    const save = !favourites.includes(id);
    setFavourites((f) => change(f, id, save));
    if (!user) return write(change(read(), id, save));
    try {
      await synced.current;
      await api(`/favourites/${id}`, { method: save ? 'PUT' : 'DELETE' });
      setFavourites((f) => change(f, id, save)); // again, in case the account list loaded in between
    } catch { setFavourites((f) => change(f, id, !save)); }
  };
  return { favourites, toggleFavourite };
}

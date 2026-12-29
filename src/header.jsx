import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useStore, api, rupees } from './lib.jsx';
import { Icon } from './icons.jsx';
import { LiveSearch } from './live-search.jsx';

export function Header() {
  const { cart, favourites, user, setUser, config } = useStore();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(''); // '', 'search' or 'account'
  const box = useRef(null);
  const params = new URLSearchParams(location.search);
  const here = (key, value) => (location.pathname === '/' && params.get(key) === value ? 'active' : '');
  const count = cart.reduce((s, i) => s + i.qty, 0);
  useEffect(() => setOpen(''), [location.pathname, location.search]);
  useEffect(() => {
    if (!open) return;
    const outside = (e) => { if (!box.current?.contains(e.target)) setOpen(''); };
    const escape = (e) => { if (e.key === 'Escape') setOpen(''); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  const toggle = (name) => setOpen(open === name ? '' : name);
  const logout = async () => { await api('/auth/logout', { method: 'POST' }); setUser(null); setOpen(''); navigate('/'); };
  if (['/login', '/reset-password'].includes(location.pathname)) return null; // that page has its own back button
  if (location.pathname.startsWith('/admin') && user?.role === 'admin') return (
    <header className="admin-header">
      <h1>Admin portal</h1>
      <Link to="/" className="logo"><img src="/img/logo-bold.png" alt="Northstore home" width="780" height="202" /></Link>
      <button className="icon" aria-label="Log out" title="Log out" onClick={logout}><Icon name="logout" /></button>
    </header>
  );
  return (
    <>
      {config.freeShippingFrom && config.topBar?.visible && <p className="promo">Free shipping on orders from {rupees(config.freeShippingFrom)}</p>}
      <header ref={box}>
        <nav className="categories" aria-label="Categories">
          <Link to="/?category=Tops" className={here('category', 'Tops')}>Tops</Link>
          <Link to="/?category=Bottoms" className={here('category', 'Bottoms')}>Bottoms</Link>
          {config.hasSale && <Link to="/?sale=1" className={`sale ${here('sale', '1')}`}>Sale</Link>}
        </nav>
        <Link to="/" className="logo"><img src="/img/logo-bold.png" alt="Northstore home" width="780" height="202" /></Link>
        <nav className="utility" aria-label="Your account">
          <button className="icon" aria-label="Search" title="Search" aria-expanded={open === 'search'} onClick={() => toggle('search')}><Icon name="search" /></button>
          {user
            ? <button className="icon" aria-label="Account" title="Account" aria-expanded={open === 'account'} onClick={() => toggle('account')}><Icon name="account" /></button>
            : <Link className="icon" to="/login" aria-label="Sign in" title="Sign in"><Icon name="account" /></Link>}
          <Link className="icon" to="/favourites" aria-label={`Favourites, ${favourites.length} saved`} title="Favourites"><Icon name="heart" />{favourites.length > 0 && <b key={favourites.length}>{favourites.length}</b>}</Link>
          <Link className="icon" to="/cart" aria-label={`Cart, ${count} items`} title="Cart"><Icon name="bag" />{count > 0 && <b key={count}>{count}</b>}</Link>
        </nav>
        {open === 'search' && <LiveSearch initial={params.get('q') || ''} onClose={() => setOpen('')} />}
        {open === 'account' && user && (
          <div className="account-menu" onClick={(e) => e.target.closest('a') && setOpen('')}>
            <p className="muted">Hi, {user.name}</p>
            <Link to="/orders">My orders</Link>
            {user.role === 'admin' && <Link to="/admin">Admin</Link>}
            <button className="link" onClick={logout}>Sign out</button>
          </div>
        )}
      </header>
    </>
  );
}

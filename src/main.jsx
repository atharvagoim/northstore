import { useEffect, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Link, Navigate, useLocation, useNavigationType } from 'react-router-dom';
import { StoreProvider, useStore } from './lib.jsx';
import { Footer } from './footer.jsx';
import { Header } from './header.jsx';
import { Favourites } from './favourites.jsx';
import { Shop, ProductPage } from './shop.jsx';
import { Cart, Checkout } from './checkout.jsx';
import { Login, Orders, ResetPassword } from './account.jsx';
import { OrderPage } from './order-page.jsx';
import { Invoice } from './invoice.jsx';
import { AuthPopup } from './auth-form.jsx';
import { Legal } from './legal.jsx';
import { Policies } from './policies.jsx';
import { Support } from './support.jsx';
import Admin from './admin.jsx';
import { fadeInPage } from './motion.js';
import './styles.css';

// This guard is only for navigation. The server enforces access on every request.
function Private({ admin, children }) {
  const { user } = useStore();
  const { pathname, search } = useLocation();
  if (user === undefined) return <p className="muted">Loading…</p>;
  if (!user) return <Navigate to="/login" state={{ from: pathname + search }} replace />;
  if (admin && user.role !== 'admin') return <p className="notice bad">Admin access only.</p>;
  return children;
}

// A newly opened page fades in and starts at the top. Going back keeps the place the browser remembers.
function StartAtTop() {
  const { pathname } = useLocation();
  const type = useNavigationType();
  useLayoutEffect(fadeInPage, [pathname]);
  useEffect(() => { if (type !== 'POP') window.scrollTo(0, 0); }, [pathname]);
  return null;
}

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <StoreProvider>
      <StartAtTop />
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<Shop />} />
          <Route path="/product/:id" element={<ProductPage />} />
          <Route path="/favourites" element={<Favourites />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Private><Checkout /></Private>} />
          <Route path="/policies" element={<Policies />} />
          <Route path="/privacy" element={<Legal key="privacy" page="privacy" />} />
          <Route path="/terms" element={<Legal key="terms" page="terms" />} />
          <Route path="/login" element={<Login />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/orders" element={<Private><Orders /></Private>} />
          <Route path="/orders/:id" element={<Private><OrderPage /></Private>} />
          <Route path="/orders/:id/invoice" element={<Private><Invoice /></Private>} />
          <Route path="/admin" element={<Private admin><Admin /></Private>} />
          <Route path="*" element={<p className="notice">Page not found. <Link to="/">Go to the shop</Link></p>} />
        </Routes>
      </main>
      <Footer />
      <Support />
      <AuthPopup />
    </StoreProvider>
  </BrowserRouter>
);

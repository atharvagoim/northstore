import { Link, useLocation } from 'react-router-dom';
import { useStore, rupees } from './lib.jsx';

export function Footer() {
  const { config, user } = useStore();
  const { pathname } = useLocation();
  if (['/login', '/reset-password'].includes(pathname)) return null; // sign in and sign up
  return (
    <footer>
      <div className="footer-main">
        <div className="footer-about">
          <Link to="/" className="logo"><img src="/img/logo-bold.png" alt="Northstore home" width="780" height="202" /></Link>
          <p>Everyday tops and bottoms for men, sent from Mumbai to all of India.</p>
        </div>
        <nav aria-label="Shop">
          <h2>Shop</h2>
          <Link to="/">All products</Link>
          <Link to="/?category=Tops">Tops</Link>
          <Link to="/?category=Bottoms">Bottoms</Link>
          {config.hasSale && <Link to="/?sale=1">Sale</Link>}
        </nav>
        <nav aria-label="Your account">
          <h2>Your account</h2>
          {!user && <Link to="/login">Sign in or sign up</Link>}
          <Link to="/orders">My orders</Link>
          <Link to="/favourites">Favourites</Link>
          <Link to="/cart">Cart</Link>
        </nav>
        <div>
          <h2>Help</h2>
          <Link to="/policies">Returns and refunds</Link>
          <Link to="/privacy">Privacy policy</Link>
          <Link to="/terms">Terms and conditions</Link>
          {config.supportEmail && <a href={`mailto:${config.supportEmail}`}>{config.supportEmail}</a>}
        </div>
        <div>
          <h2>Delivery and payment</h2>
          {config.freeShippingFrom && <p>Free shipping from {rupees(config.freeShippingFrom)}</p>}
          <p>Cash on delivery</p>
          {config.payments && <p>Online payment with Razorpay</p>}
        </div>
      </div>
      <div className="footer-end">
        <p>© {new Date().getFullYear()} Northstore. All rights reserved.</p>
        <p>Prices are in Indian rupees and include all taxes.</p>
      </div>
    </footer>
  );
}

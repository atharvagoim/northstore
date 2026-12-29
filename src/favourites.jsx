import { Link } from 'react-router-dom';
import { useProducts, useStore, Loading } from './lib.jsx';
import { Icon } from './icons.jsx';
import { ProductCard } from './shop.jsx';

export function FavouriteButton({ product }) {
  const { favourites, toggleFavourite } = useStore();
  const saved = favourites.includes(product.id);
  return (
    <button type="button" className="fav" aria-pressed={saved} aria-label={`Save ${product.name} to favourites`} onClick={() => toggleFavourite(product.id)}>
      <Icon name="heart" filled={saved} />
    </button>
  );
}

export function Favourites() {
  const { favourites, user } = useStore();
  const { data, error } = useProducts(favourites);
  const saved = !favourites.length ? [] : data && favourites.map((id) => data.products.find((p) => p.id === id)).filter(Boolean);
  return (
    <>
      <h1>Favourites</h1>
      {user === null && <p className="notice"><Link to="/login" state={{ from: '/favourites' }}>Sign in</Link> to keep your favourites in your account and see them on any device.</p>}
      {!saved ? <Loading error={error} /> : !saved.length ? <p className="notice">Nothing saved yet. Tap the heart on a product to keep it here. <Link to="/">Go to the shop</Link></p>
        : <div className="grid">{saved.map((p) => <ProductCard key={p.id} p={p} />)}</div>}
    </>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from './lib.jsx';
import { Quantity } from './quantity.jsx';

// Size, quantity and Add to cart, on the product page and in the quick view.
export function Purchase({ p }) {
  const { add } = useStore();
  const [size, setSize] = useState('');
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(''); // '', 'yes' or 'failed'
  const chosen = p.sizes.find((v) => v.size === size);
  const max = Math.min(10, chosen?.lowStock || 10);
  const addToCart = () => { setAdded('yes'); add(p.id, size, qty).then((saved) => { if (!saved) setAdded('failed'); }); };
  return (
    <div className="purchase">
      <b>{p.category === 'Bottoms' ? 'Waist size' : 'Size'}</b>
      <div className="chips">
        {p.sizes.map((v) => (
          <button key={v.size} disabled={!v.inStock} className={v.size === size ? 'on' : ''} aria-pressed={v.size === size}
            onClick={() => { setSize(v.size); setQty(1); setAdded(''); }}>{v.size}</button>
        ))}
      </div>
      {chosen?.lowStock && <p className="stock low">Only {chosen.lowStock} left in this size</p>}
      {p.inStock && (
        <div className="buy">
          <Quantity value={qty} max={max} onChange={setQty} />
          <button className="primary" disabled={!size} onClick={addToCart}>{size ? 'Add to cart' : 'Choose a size'}</button>
        </div>
      )}
      <div role="status">
        {added === 'failed' && <p className="notice bad">We could not add this to your cart. Please try again.</p>}
        {added === 'yes' && <p className="notice good">Added. <Link to="/cart">View cart</Link></p>}
      </div>
    </div>
  );
}

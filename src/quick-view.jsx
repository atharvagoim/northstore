import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Price } from './lib.jsx';
import { Icon } from './icons.jsx';
import { Purchase } from './purchase.jsx';
import { sized } from './images.js';
import { closeSoftly } from './motion.js';

// The + on a product card. Opens a small preview to choose a size and add to the cart.
export function QuickView({ product: p }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef(null);
  useEffect(() => { if (open) { dialog.current.showModal(); dialog.current.firstChild.focus(); } }, [open]);
  const close = () => closeSoftly(dialog.current);
  return (
    <span className="quick-spot">
      <button type="button" className="quick-open" aria-label={`Quick view of ${p.name}`} title="Quick view" aria-haspopup="dialog" onClick={() => setOpen(true)}><Icon name="plus" /></button>
      {open && createPortal(
        <dialog ref={dialog} className="quick" aria-label={p.name} onClose={() => setOpen(false)} onClick={(e) => e.target === dialog.current && close()}>
          <div className="quick-inside" tabIndex={-1}>
            <img src={sized(p.image, 600)} alt={p.name} />
            <div className="quick-head"><small className="muted">{p.category}</small><h2>{p.name}</h2><Price p={p} />{!p.inStock && <span className="stock out"> Sold out</span>}</div>
            <div className="quick-buy"><Purchase p={p} /><Link className="button" to={`/product/${p.id}`}>More details</Link></div>
            <button type="button" className="icon quick-close" aria-label="Close" onClick={close}><Icon name="close" /></button>
          </div>
        </dialog>, document.body)}
    </span>
  );
}

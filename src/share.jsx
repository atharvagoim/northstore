import { useEffect, useState } from 'react';
import { Icon } from './icons.jsx';

// Opens the device's own share menu where there is one, and copies the link everywhere else.
export function ShareButton({ product }) {
  const [state, setState] = useState(''); // '', 'copied' or 'manual'
  const url = `${window.location.origin}/product/${product.id}`;
  useEffect(() => {
    if (state !== 'copied') return;
    const t = setTimeout(() => setState(''), 3000);
    return () => clearTimeout(t);
  }, [state]);
  const share = async () => {
    if (navigator.share) {
      try { return await navigator.share({ title: product.name, text: `${product.name} at Northstore`, url }); }
      catch (e) { if (e.name === 'AbortError') return; } // closed without sharing
    }
    try { await navigator.clipboard.writeText(url); setState('copied'); }
    catch { setState('manual'); } // the browser does not allow copying, so show the link
  };
  return (
    <div className="share">
      <button className="icon" onClick={share} aria-label="Share this product" title="Share"><Icon name="share" /></button>
      <span className="share-note" role="status">{state === 'copied' && 'Link copied'}</span>
      {state === 'manual' && <label className="share-link">Copy this link<input readOnly autoFocus value={url} onFocus={(e) => e.target.select()} onBlur={() => setState('')} /></label>}
    </div>
  );
}

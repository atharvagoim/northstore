import { Link } from 'react-router-dom';
import { useStore, rupees } from './lib.jsx';
import { showProducts } from './banner.jsx';

// A strip of short lines moving slowly across the home page. Each line only shows while it is true.
export function Taglines() {
  const { config } = useStore();
  const lines = [
    { text: 'Shop now', go: showProducts },
    config.hasSale && { text: config.banner?.offer || 'Sale now on', to: '/?sale=1', sale: true },
    config.freeShippingFrom && config.topBar?.visible && { text: `Free shipping from ${rupees(config.freeShippingFrom)}`, go: showProducts },
    { text: '7-day returns', to: '/policies' },
    { text: 'Cash on delivery', go: showProducts },
  ].filter(Boolean);
  // The second copy follows the first so the loop has no gap. Screen readers and the keyboard skip it.
  const group = (copy) => (
    <ul aria-hidden={copy || undefined}>
      {lines.map(({ text, to, go, sale }) => (
        <li key={text} className={sale ? 'sale' : undefined}>
          {to ? <Link to={to} tabIndex={copy ? -1 : undefined}>{text}</Link> : <button tabIndex={copy ? -1 : undefined} onClick={go}>{text}</button>}
        </li>
      ))}
    </ul>
  );
  return (
    <section className="taglines" aria-label="Offers" onBlur={(e) => { e.currentTarget.scrollLeft = 0; }}>
      <div>{group(false)}{group(true)}</div>
    </section>
  );
}

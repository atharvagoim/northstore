import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from './lib.jsx';
import { BannerPicture } from './banner-picture.jsx';
import { stillPreferred } from './motion.js';

const SECONDS = 5; // time each picture is shown
export const showProducts = () => document.getElementById('products')?.scrollIntoView({ behavior: stillPreferred() ? 'auto' : 'smooth' });

// The admin edits the banner in Admin > Storefront. Two or more pictures become a slideshow.
export function Banner() {
  const { config } = useStore();
  const { banner } = config;
  const count = banner?.images.length || 0;
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false); // paused while the pointer or keyboard focus is on the banner
  useEffect(() => {
    if (count < 2 || held || stillPreferred()) return;
    const t = setTimeout(() => setIndex((i) => (i + 1) % count), SECONDS * 1000);
    return () => clearTimeout(t);
  }, [count, held, index]);

  if (!banner) return <section className="banner" aria-hidden="true" />; // holds the space while loading
  if (!banner.visible) return null;
  const current = index % count;
  return (
    <section className="banner" aria-label="Welcome" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      {banner.images.map((src, i) => <BannerPicture key={src + i} src={src} crops={banner.crops} className={i === current ? 'on' : ''} />)}
      {config.hasSale && banner.offer && <Link className="offer" to="/?sale=1">{banner.offer.replace(/^(up ?to) /i, '$1\n')}</Link>}
      <button className="shop-now" onClick={showProducts}>Shop now</button>
      {count > 1 && (
        <div className="slides">
          {banner.images.map((src, i) => <button key={src + i} className="dot" aria-label={`Show picture ${i + 1} of ${count}`} aria-current={i === current} onClick={() => setIndex(i)} />)}
        </div>
      )}
    </section>
  );
}

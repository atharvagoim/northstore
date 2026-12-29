import { useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import { sized } from './images.js';

const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// A product's pictures: swipe or scroll sideways, or use the small pictures and arrows.
export function Gallery({ images, name }) {
  const track = useRef(null);
  const [index, setIndex] = useState(0);
  const count = images.length;
  const show = (i) => track.current.scrollTo({ left: i * track.current.clientWidth, behavior: still() ? 'auto' : 'smooth' });
  if (count === 1) return <div className="product-image"><img src={sized(images[0], 1000)} alt={name} /></div>;
  return (
    <div className="product-image gallery" role="group" aria-label={`Pictures of ${name}`}>
      <div className="gallery-main">
        <div className="track" ref={track} onScroll={(e) => setIndex(Math.round(e.target.scrollLeft / e.target.clientWidth))}>
          {images.map((src, i) => <img key={src + i} src={sized(src, 1000)} alt={`${name}, picture ${i + 1} of ${count}`} loading={i ? 'lazy' : undefined} />)}
        </div>
        <button className="arrow back" aria-label="Previous picture" disabled={!index} onClick={() => show(index - 1)}><Icon name="back" /></button>
        <button className="arrow next" aria-label="Next picture" disabled={index >= count - 1} onClick={() => show(index + 1)}><Icon name="next" /></button>
      </div>
      <div className="thumbs">
        {images.map((src, i) => (
          <button key={src + i} aria-label={`Show picture ${i + 1} of ${count}`} aria-current={i === index} onClick={() => show(i)}><img src={sized(src, 160)} alt="" /></button>
        ))}
      </div>
    </div>
  );
}

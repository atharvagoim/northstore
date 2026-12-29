import { useEffect, useRef, useState } from 'react';
import { place, viewFor } from './crop.js';
import { sized } from './images.js';

// Fills its parent with the picture, or with the part the admin chose for this shape of screen.
export function BannerPicture({ src, crops, width = 1920, ...props }) {
  const img = useRef(null);
  const [box, setBox] = useState(null);
  const crop = crops?.find((c) => c.src === src);
  // A cropped picture is enlarged, so ask for more detail.
  const [load] = useState(() => { const c = crop?.[window.innerWidth > 700 ? 'wide' : 'phone']; return c ? Math.min(3840, Math.ceil(width / c.w / 100) * 100) : width; });
  const measure = () => {
    const el = img.current, parent = el?.parentElement;
    if (el?.naturalWidth && parent.clientHeight) setBox({ picture: { width: el.naturalWidth, height: el.naturalHeight }, width: parent.clientWidth, height: parent.clientHeight });
  };
  useEffect(() => {
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(img.current.parentElement);
    return () => watch.disconnect();
  }, []);
  const chosen = box && crop?.[viewFor(box.width, box.height)];
  const style = chosen ? { ...place(chosen, box.picture, box), right: 'auto', bottom: 'auto', maxWidth: 'none', objectFit: 'fill' }
    : crop && !box ? { visibility: 'hidden' } : undefined;
  return <img ref={img} src={sized(src, load)} alt="" onLoad={measure} style={style} {...props} />;
}

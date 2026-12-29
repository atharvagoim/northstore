import { useEffect, useRef, useState } from 'react';
import { VIEWS, MAX_ZOOM, cropAt, automatic, positionOf } from './crop.js';
import { sized } from './images.js';

// Drag the picture and zoom. `onDone` gets { wide, phone }; null means the automatic position.
export function CropDialog({ src, value, onDone, onClose }) {
  const dialog = useRef(null);
  const [view, setView] = useState('wide');
  const [crops, setCrops] = useState({ wide: value?.wide || null, phone: value?.phone || null });
  const [shape, setShape] = useState(0); // width / height, once the picture has loaded
  const [failed, setFailed] = useState(false);
  const drag = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);

  const crop = shape ? crops[view] || automatic(view, shape) : null;
  const position = crop && positionOf(view, shape, crop);
  const move = (next) => setCrops((c) => ({ ...c, [view]: cropAt(view, shape, { ...position, ...next }) }));
  const start = (e) => { if (!crop) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, position, crop }; };
  const dragging = (e) => {
    const d = drag.current;
    if (!d) return;
    const frame = e.currentTarget.getBoundingClientRect();
    move({ cx: d.position.cx - ((e.clientX - d.x) / frame.width) * d.crop.w, cy: d.position.cy - ((e.clientY - d.y) / frame.height) * d.crop.h });
  };
  const stop = () => { drag.current = null; };
  const keys = (e) => {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!by || !crop) return;
    e.preventDefault();
    move({ cx: position.cx + by[0] * crop.w * 0.02, cy: position.cy + by[1] * crop.h * 0.02 });
  };
  const pct = (v) => `${v * 100}%`;
  return (
    <dialog ref={dialog} className="crop-dialog" aria-labelledby="crop-title" onClose={onClose}>
      <div className="row between"><h3 id="crop-title">Crop banner picture</h3><button type="button" className="link" onClick={() => dialog.current.close()}>Cancel</button></div>
      <div className="chips">
        {Object.entries(VIEWS).map(([k, v]) => <button type="button" key={k} className={k === view ? 'on' : ''} aria-pressed={k === view} onClick={() => setView(k)}>{v.label}</button>)}
      </div>
      <div className={`crop-frame ${view}`} style={{ aspectRatio: VIEWS[view].ratio }} tabIndex={0} role="group" aria-label={`Part shown on ${VIEWS[view].label.toLowerCase()}. Use the arrow keys to move the picture.`}
        onPointerDown={start} onPointerMove={dragging} onPointerUp={stop} onPointerCancel={stop} onKeyDown={keys}>
        <img src={sized(src, 1920)} alt="" draggable={false} onError={() => setFailed(true)} onLoad={(e) => e.target.naturalHeight && setShape(e.target.naturalWidth / e.target.naturalHeight)}
          style={crop ? { width: pct(1 / crop.w), height: pct(1 / crop.h), left: pct(-crop.x / crop.w), top: pct(-crop.y / crop.h) } : { visibility: 'hidden' }} />
      </div>
      {failed && <p className="err">This picture could not be loaded.</p>}
      <label className="crop-zoom">Zoom
        <input type="range" min="1" max={MAX_ZOOM} step="0.01" disabled={!crop} value={position?.zoom || 1} onChange={(e) => move({ zoom: +e.target.value })} />
      </label>
      <p className="muted">Drag the picture to choose what shows. Computers and phones are set separately, and very wide or narrow screens may trim the edges a little.</p>
      <div className="row between">
        <button type="button" disabled={!crops[view]} onClick={() => setCrops((c) => ({ ...c, [view]: null }))}>Undo crop for {VIEWS[view].label.toLowerCase()}</button>
        <button type="button" className="primary" disabled={!crop} onClick={() => { onDone(crops); dialog.current.close(); }}>Use this crop</button>
      </div>
    </dialog>
  );
}

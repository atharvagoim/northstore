import { useState } from 'react';
import { Field } from './lib.jsx';
import { Icon } from './icons.jsx';
import { sized, uploadImage, ACCEPT } from './images.js';

const MAX = 8;

// The pictures in the admin product form. The first one is the main picture.
// `change` takes a function from the old list to the new one, so uploads never undo other edits.
export function ProductImages({ images, change, uploading, setUploading, error }) {
  const [address, setAddress] = useState('');
  const [problem, setProblem] = useState('');
  const full = images.length >= MAX;
  const upload = async (e) => {
    const files = [...e.target.files];
    e.target.value = ''; // lets the same file be chosen again
    if (!files.length) return;
    if (images.length + files.length > MAX) return setProblem(`Use at most ${MAX} pictures`);
    setProblem(''); setUploading(true);
    try { for (const file of files) { const src = await uploadImage(file); change((list) => [...list, src]); } }
    catch (err) { setProblem(err.message); }
    setUploading(false);
  };
  const addAddress = () => {
    const src = address.trim();
    if (!/^(https:\/\/|\/img\/)/.test(src)) return setProblem('Use an https:// URL or /img/ path');
    if (images.includes(src)) return setProblem('That picture is already added');
    setProblem(''); change((list) => [...list, src]); setAddress('');
  };
  const swap = (i) => change((list) => list.map((src, n) => (n === i - 1 ? list[i] : n === i ? list[i - 1] : src)));
  return (
    <fieldset className="pictures">
      <legend>Photos</legend>
      <div className="picture-list">
        {images.map((src, i) => (
          <div key={src + i}>
            <img src={sized(src, 240)} alt={`Picture ${i + 1}`} />
            <button type="button" className="picture-remove" disabled={uploading} aria-label={`Remove picture ${i + 1}`} title="Remove" onClick={() => change((list) => list.filter((_, n) => n !== i))}><Icon name="close" /></button>
            {i === 0 ? <b>Main photo</b> : <span>
              <button type="button" className="link" disabled={uploading} aria-label={`Make picture ${i + 1} the main one`} onClick={() => change((list) => [list[i], ...list.filter((_, n) => n !== i)])}>Make main</button>
              {i > 1 && <button type="button" className="link" disabled={uploading} aria-label={`Move picture ${i + 1} earlier`} title="Move earlier" onClick={() => swap(i)}>‹ Move</button>}
            </span>}
          </div>
        ))}
        {!full && <label className="picture-add"><input type="file" multiple accept={ACCEPT} disabled={uploading} onChange={upload} /><Icon name="plus" />{uploading ? 'Uploading…' : 'Add photos'}</label>}
      </div>
      <p className="muted">Up to {MAX}. Upright 3:4 photos look best.</p>
      {(problem || error) && <p className="err" role="alert">{problem || error}</p>}
      <details><summary>Use a web address instead</summary>
        <div className="add-image"><Field label="Image address" placeholder="https://…" value={address} onChange={(e) => setAddress(e.target.value)} /><button type="button" disabled={uploading || full || !address.trim()} onClick={addAddress}>Add</button></div>
      </details>
    </fieldset>
  );
}

import { useState } from 'react';
import { api, useLoad, useStore, Field, Loading } from './lib.jsx';
import { uploadImage, ACCEPT } from './images.js';
import { Icon } from './icons.jsx';
import { BannerPicture } from './banner-picture.jsx';
import { CropDialog } from './crop-dialog.jsx';

const MAX = 8;

// One part of the shop: its name, a switch to show or hide it, then its settings.
function Part({ title, about, children, ...box }) {
  return (
    <section className="order-card store-card">
      <header>
        <div><h3>{title}</h3><span className={`pill ${box.checked ? 'paid' : ''}`}>{box.checked ? 'On' : 'Off'}</span><small>{about}</small></div>
        <label className="check"><input type="checkbox" aria-label={`Show: ${title}`} {...box} /> Show</label>
      </header>
      {children && <div className="store-fields">{children}</div>}
    </section>
  );
}

export function Storefront() {
  const { data, error } = useLoad('/admin/storefront');
  return data ? <Editor {...data} /> : <Loading error={error} />;
}

function Editor({ storefront, defaults }) {
  const { reloadConfig } = useStore();
  const [form, setForm] = useState(storefront);
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState(null);
  const [saved, setSaved] = useState(false);
  const [address, setAddress] = useState('');
  const [cropping, setCropping] = useState(null); // the picture being cropped
  const set = (part, k, v) => { setSaved(false); setForm((f) => ({ ...f, [part]: { ...f[part], [k]: v } })); };
  const text = (part, k) => ({ value: form[part][k], error: problem?.details?.[`${part}.${k}`], onChange: (e) => set(part, k, e.target.value) });
  const check = (part, k) => ({ checked: form[part][k], onChange: (e) => set(part, k, e.target.checked) });
  const { images, crops = [] } = form.banner;
  const cropOf = (src) => crops.find((c) => c.src === src);
  const saveCrop = (src, { wide, phone }) => set('banner', 'crops', [...crops.filter((c) => c.src !== src), ...(wide || phone ? [{ src, wide, phone }] : [])]);
  const changeImages = (fn) => { setSaved(false); setProblem(null); setForm((f) => ({ ...f, banner: { ...f.banner, images: fn(f.banner.images) } })); };
  const add = (src) => changeImages((list) => [...list, src]);
  const remove = (i) => changeImages((list) => list.filter((_, n) => n !== i));
  const moveUp = (i) => changeImages((list) => list.map((src, n) => (n === i - 1 ? list[i] : n === i ? list[i - 1] : src)));
  const upload = async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length) return;
    if (images.length + files.length > MAX) return setProblem(new Error(`Use at most ${MAX} images`));
    setProblem(null); setBusy('upload');
    try {
      let src;
      for (const file of files) add(src = await uploadImage(file, '/banners'));
      if (files.length === 1) setCropping(src); // straight on to cropping
    } catch (err) { setProblem(err); }
    setBusy('');
  };
  const addAddress = () => {
    const src = address.trim();
    if (!/^(https:\/\/|\/img\/)/.test(src)) return setProblem(new Error('Use an https:// URL or /img/ path'));
    add(src); setAddress('');
  };
  const save = async (e) => {
    e.preventDefault(); setProblem(null); setBusy('save');
    try { await api('/admin/storefront', { method: 'PUT', body: form }); await reloadConfig(); setSaved(true); } catch (err) { setProblem(err); }
    setBusy('');
  };
  return (
    <>
    {cropping && <CropDialog src={cropping} value={cropOf(cropping)} onDone={(c) => saveCrop(cropping, c)} onClose={() => setCropping(null)} />}
    <form className="store-form" onSubmit={save} noValidate>
      <Part title="Free shipping message" about="The line above the header. Hiding it does not change free shipping at checkout." {...check('topBar', 'visible')} />
      <Part title="Home page banner" about="With two or more pictures it becomes a slideshow, in this order." {...check('banner', 'visible')}>
        <div className="picture-list banner-list">
          {images.map((src, i) => (
            <div key={src + i}>
              <div className="thumb"><BannerPicture key={JSON.stringify(cropOf(src))} src={src} crops={crops} width={480} alt={`Banner picture ${i + 1}`} /></div>
              <button type="button" className="picture-remove" disabled={!!busy} aria-label={`Remove banner picture ${i + 1}`} title="Remove" onClick={() => remove(i)}><Icon name="close" /></button>
              <span>
                <b>{i + 1}{cropOf(src) && <small className="muted"> · Cropped</small>}</b>
                {i > 0 && <button type="button" className="link" disabled={!!busy} aria-label={`Move banner picture ${i + 1} earlier`} onClick={() => moveUp(i)}>Move earlier</button>}
                <button type="button" className="link" disabled={!!busy} aria-label={`Crop banner picture ${i + 1}`} onClick={() => setCropping(src)}>Crop</button>
              </span>
            </div>
          ))}
          {images.length < MAX && <label className="picture-add"><Icon name="plus" />{busy === 'upload' ? 'Uploading…' : 'Add pictures'}<input type="file" multiple accept={ACCEPT} disabled={!!busy} onChange={upload} /></label>}
        </div>
        {!images.length && <p className="err">Add at least one picture, or hide the banner.</p>}
        <p className="muted">Up to {MAX} pictures. Wide ones work best, about 1920 × 800.</p>
        <details>
          <summary>Add a picture by its web address</summary>
          <div className="add-image"><Field label="Picture address (https URL or /img/ path)" value={address} onChange={(e) => setAddress(e.target.value)} /><button type="button" disabled={!!busy || !address.trim() || images.length >= MAX} onClick={addAddress}>Add</button></div>
        </details>
        <Field label="Offer text, top right (optional)" placeholder="Up to 30% off" maxLength={40} {...text('banner', 'offer')} />
        <p className="muted">It opens the Sale page, and only shows while something is on sale.</p>
      </Part>
      <Part title="Sign-up popup" about="Shown to visitors who are not signed in." {...check('popup', 'enabled')}>
        <Field label="Heading" maxLength={60} {...text('popup', 'title')} />
        <Field label="Text (optional)" as="textarea" rows="2" maxLength={200} {...text('popup', 'text')} />
      </Part>
      <div className="store-save">
        {problem && <p className="notice bad" role="alert">{problem.message}</p>}
        {saved && <p className="notice good" role="status">Saved. The shop is updated.</p>}
        <div className="row">
          <button className="primary" disabled={!!busy}>{busy === 'save' ? 'Saving…' : 'Save changes'}</button>
          <button type="button" disabled={!!busy} onClick={() => { setSaved(false); setProblem(null); setForm(defaults); }}>Fill in the original settings</button>
        </div>
      </div>
    </form>
    </>
  );
}

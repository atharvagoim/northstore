import { api } from './lib.jsx';

// ImageKit resizes on the fly; other images (such as /img/ artwork) are returned unchanged.
export const sized = (url, width) => (url?.startsWith('https://ik.imagekit.io/') && !url.includes('?') ? `${url}?tr=w-${width}` : url);

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
export const ACCEPT = TYPES.join(',');

export async function uploadImage(file, folder = '/products') {
  if (!TYPES.includes(file.type)) throw new Error('Choose a JPG, PNG, WebP or AVIF image');
  if (file.size > 10 * 1024 * 1024) throw new Error('Choose an image under 10 MB');
  const auth = await api('/admin/images/auth', { method: 'POST' });
  const form = new FormData();
  Object.entries({ ...auth, fileName: file.name, folder, useUniqueFileName: 'true' }).forEach(([k, v]) => form.append(k, v));
  form.append('file', file);
  const res = await fetch('https://upload.imagekit.io/api/v1/files/upload', { method: 'POST', body: form })
    .catch(() => { throw new Error('Could not reach ImageKit. Please try again.'); });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.url) throw new Error(data.message || 'Image upload failed');
  return data.url;
}

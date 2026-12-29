import crypto from 'node:crypto';
import { fail } from './http.js';

// Short-lived credentials for one browser upload to ImageKit. The private key never leaves the server.
export function uploadAuth() {
  const { IMAGEKIT_PUBLIC_KEY: publicKey, IMAGEKIT_PRIVATE_KEY: privateKey } = process.env;
  if (!publicKey || !privateKey) fail(503, 'Image upload is not set up. Add the ImageKit keys on the server.');
  const token = crypto.randomUUID();
  const expire = Math.floor(Date.now() / 1000) + 600;
  const signature = crypto.createHmac('sha1', privateKey).update(token + expire).digest('hex');
  return { publicKey, token, expire, signature };
}

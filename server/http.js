import { z } from 'zod';

export class HttpError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}
export const fail = (status, message) => { throw new HttpError(status, message); };

export function parse(schema, data) {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  const details = Object.fromEntries(r.error.issues.map((i) => [i.path.join('.'), i.message]));
  throw new HttpError(400, 'Please check the highlighted fields', details);
}

export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid ID');
export const checkId = (id) => (objectId.safeParse(id).success ? id : fail(404, 'Not found'));

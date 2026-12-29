import jwt from 'jsonwebtoken';
import { User } from './models.js';
import { fail } from './http.js';

const secret = () => {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) throw new Error('JWT_SECRET must be set (32+ characters)');
  return s;
};
const cookie = () => ({ httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });

export function startSession(res, user) {
  const token = jwt.sign({ sub: user.id, v: user.sessionVersion || 0 }, secret(), { expiresIn: '7d' });
  res.cookie('session', token, { ...cookie(), maxAge: 7 * 864e5 });
}
export const endSession = (res) => res.clearCookie('session', cookie());

// The role is read from the database on every request, never from the client.
export async function loadUser(req, _res, next) {
  const token = req.cookies.session;
  if (token) {
    try {
      const { sub, v = 0 } = jwt.verify(token, secret());
      const user = await User.findById(sub);
      if (user && (user.sessionVersion || 0) === v) req.user = user; // a changed password ends older sessions
    }
    catch (e) { if (!e.name.includes('Token') && e.name !== 'JsonWebTokenError') return next(e); }
  }
  next();
}
export const requireUser = (req, _res, next) => (req.user ? next() : fail(401, 'Please sign in'));
export const requireAdmin = (req, _res, next) => {
  if (!req.user) fail(401, 'Please sign in');
  if (req.user.role !== 'admin') fail(403, 'Admin access only');
  next();
};
export const publicUser = (u) => u && ({ id: u.id, name: u.name, email: u.email, role: u.role });

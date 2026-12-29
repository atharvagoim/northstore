import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { User } from './models.js';
import { fail } from './http.js';
import { sendEmail, siteLink } from './email.js';

const MINUTES = 60;
const hash = (token) => crypto.createHash('sha256').update(token).digest('hex');

// Only a scrambled copy of the link's code is stored. Admin passwords are set with `npm run seed`,
// so someone who gets into an admin's mailbox cannot take over the store.
export async function sendReset(email) {
  const user = await User.findOne({ email, role: 'customer' });
  if (!user) return;
  const token = crypto.randomBytes(32).toString('base64url');
  await User.updateOne({ _id: user._id }, { resetHash: hash(token), resetExpires: new Date(Date.now() + MINUTES * 60e3) });
  await sendEmail({ to: user.email, subject: 'Choose a new password', lines: [`Hello ${user.name},`,
    `Use this link within ${MINUTES} minutes to choose a new password. It works once.`, 'If you did not ask for this, you can ignore this email. Your password stays the same.'],
  // After the #, the code is not sent to servers or shown in their logs.
  button: { text: 'Choose a new password', url: siteLink(`/reset-password#${token}`) } });
}

// Changing the password signs the account out everywhere else.
export async function resetPassword(token, password) {
  const user = await User.findOneAndUpdate({ resetHash: hash(token), resetExpires: { $gt: new Date() }, role: 'customer' },
    { $set: { passwordHash: await bcrypt.hash(password, 10) }, $unset: { resetHash: '', resetExpires: '' }, $inc: { sessionVersion: 1 } }, { returnDocument: 'after' });
  if (!user) fail(400, 'This link has expired or was already used. Ask for a new one.');
  await sendEmail({ to: user.email, subject: 'Your password was changed', lines: [`Hello ${user.name},`, 'The password for your Northstore account was just changed. If this was not you, ask for a new password and contact us.'] });
  return user;
}

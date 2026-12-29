// npm run seed:samples                    adds sample customers, products, orders and reviews
// npm run seed:samples -- --no-reviews    the same without reviews, so nothing shows in the shop
// npm run seed:samples -- --new-password  also gives the sample customers a new password
// npm run seed:samples -- --remove        deletes the sample customers, orders and reviews
import 'dotenv/config';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { connect } from './db.js';
import { User } from './models.js';
import { seedSamples, removeSamples, sampleEmails } from './sample-data.js';

await connect();
if (process.argv.includes('--remove')) {
  await removeSamples();
  console.log('Removed sample customers, orders and reviews');
} else {
  const existing = await User.countDocuments({ email: { $in: sampleEmails } });
  const password = existing < sampleEmails.length || process.argv.includes('--new-password') ? crypto.randomBytes(9).toString('base64url') : undefined;
  await seedSamples(password, { withReviews: !process.argv.includes('--no-reviews') });
  console.log(`Sample customers: ${sampleEmails.join(', ')}\n${password ? `Password for all of them: ${password}` : 'Their password has not changed'}`);
}
await mongoose.disconnect();

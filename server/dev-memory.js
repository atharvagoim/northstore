// Demo: temporary database, random session secret, data is lost on exit.
// Razorpay test keys are read from .env if present.
import 'dotenv/config';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
const adminPassword = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
Object.assign(process.env, {
  MONGODB_URI: mongo.getUri('northstore'),
  JWT_SECRET: crypto.randomBytes(32).toString('hex'),
});
execSync('npx vite build', { stdio: 'inherit' });
const { connect } = await import('./db.js');
const { seed } = await import('./seed-data.js');
await connect();
await seed({ adminEmail: 'admin@example.com', adminPassword });
const { seedSamples } = await import('./sample-data.js');
const samplePassword = crypto.randomBytes(9).toString('base64url');
const sampleEmails = await seedSamples(samplePassword);
await import('./index.js');
console.log(`Admin login: admin@example.com / ${adminPassword}`);
console.log(`Sample customers: ${sampleEmails.join(', ')} / ${samplePassword}`);

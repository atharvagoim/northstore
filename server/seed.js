import 'dotenv/config';
import mongoose from 'mongoose';
import { connect } from './db.js';
import { seed } from './seed-data.js';

await connect();
await seed({ adminEmail: process.env.ADMIN_EMAIL, adminPassword: process.env.ADMIN_PASSWORD });
console.log('Seeded admin, sample products and discount codes');
await mongoose.disconnect();

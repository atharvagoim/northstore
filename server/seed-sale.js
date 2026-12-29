// npm run seed:sale                puts the seeded products on sale
// npm run seed:sale -- --remove    puts their original prices back
import 'dotenv/config';
import mongoose from 'mongoose';
import { connect } from './db.js';
import { startSale, endSale } from './sale-data.js';

await connect();
const remove = process.argv.includes('--remove');
const count = await (remove ? endSale() : startSale());
console.log(`${remove ? 'Original prices restored' : 'Sale prices added'}: ${count} products`);
await mongoose.disconnect();

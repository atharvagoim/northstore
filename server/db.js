import mongoose from 'mongoose';
let pending;
export function connect() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set');
  pending ||= mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 })
    .catch((e) => { pending = null; throw e; });
  return pending;
}

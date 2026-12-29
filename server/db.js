import mongoose from 'mongoose';
let pending;
export function connect() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set');
  pending ||= mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 })
    .catch((e) => { pending = null; throw e; });
  return pending;
}

// Everything inside happens, or nothing does. MongoDB runs `work` again if another request got in the way,
// so it must only touch the database. Every query in it needs `{ session }`. Needs a replica set, which Atlas is.
export const inTransaction = (work) =>
  mongoose.connection.withSession((session) => session.withTransaction(() => work(session)));

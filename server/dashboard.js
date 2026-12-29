import { Order, Product } from './models.js';

const DAYS = 30;
const ZONE = 'Asia/Kolkata';
const dayKey = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(d); // 2026-12-30

// Money received: paid online, or handed over on delivery. Cancelled orders never count.
const RECEIVED = { status: { $ne: 'cancelled' }, $or: [{ paymentStatus: 'paid' }, { status: 'delivered' }] };
// Online orders that have not been paid must not be sent.
const TO_SHIP = { status: { $in: ['placed', 'confirmed'] }, $or: [{ paymentMethod: 'cod' }, { paymentStatus: 'paid' }] };

export async function dashboard() {
  const now = Date.now();
  const days = Array.from({ length: DAYS }, (_, i) => dayKey(new Date(now - (DAYS - 1 - i) * 864e5)));
  const [lowStock, statuses, revenue, toShip, sales, bestSellers, recent] = await Promise.all([
    Product.find({ active: true, $expr: { $lte: [{ $min: '$sizes.stock' }, '$lowStockAt'] } }).sort({ name: 1 }),
    Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Order.aggregate([{ $match: RECEIVED }, { $group: { _id: null, total: { $sum: '$total' } } }]),
    Order.countDocuments(TO_SHIP),
    Order.aggregate([
      { $match: { ...RECEIVED, createdAt: { $gte: new Date(`${days[0]}T00:00:00+05:30`) } } },
      { $group: { _id: { $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone: ZONE } }, total: { $sum: '$total' }, orders: { $sum: 1 } } }]),
    Order.aggregate([
      { $match: RECEIVED }, { $sort: { createdAt: 1 } }, { $unwind: '$items' },
      { $group: { _id: '$items.product', name: { $last: '$items.name' }, image: { $last: '$items.image' }, qty: { $sum: '$items.qty' } } },
      { $sort: { qty: -1, name: 1 } }, { $limit: 5 }]),
    Order.find().sort({ createdAt: -1 }).limit(5).select('orderNo customer.name total status createdAt').lean(),
  ]);
  const byDay = new Map(sales.map((s) => [s._id, s]));
  return {
    lowStock, toShip, bestSellers, recent, revenue: revenue[0]?.total || 0,
    byStatus: Object.fromEntries(statuses.map((s) => [s._id, s.count])),
    sales: days.map((day) => ({ day, total: byDay.get(day)?.total || 0, orders: byDay.get(day)?.orders || 0 })),
  };
}

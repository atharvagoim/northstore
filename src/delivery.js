// Delivery estimates for orders sent from the store in Mumbai.
// Days are working days (Monday to Saturday) from today, including packing. Edit them to match your courier.
// The first matching zone wins. PIN prefixes follow India Post's regions.
export const ZONES = [
  { area: 'Mumbai area', days: [1, 2], pins: /^(400|401|421)/ },
  { area: 'Remote areas', days: [6, 9], pins: /^(1[789]|744|78|79|9|68255)/ }, // Himachal, J&K, Ladakh, North-East, islands, army post
  { area: 'Maharashtra and Goa', days: [2, 4], pins: /^4[0-4]/ },
  { area: 'West, central and nearby south India', days: [3, 5], pins: /^(3[6-9]|4[5-9]|5[0-36-9])/ },
  { area: 'Rest of India', days: [4, 6], pins: /^(1[1-6]|2[0-8]|3[0-4]|6[0-47-9]|7[0-7]|8[0-5])/ },
];

function addWorkingDays(date, count) {
  const d = new Date(date);
  while (count > 0) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() !== 0) count--; }
  return d;
}

// Returns null when the PIN code is not a valid Indian one.
export function estimate(pin, now = new Date()) {
  const zone = /^[1-9]\d{5}$/.test(pin) && ZONES.find((z) => z.pins.test(pin));
  if (!zone) return null;
  const today = new Date(now.getTime() + 5.5 * 3600e3); // Mumbai's calendar day, whatever the visitor's time zone
  const [from, to] = zone.days.map((n) => addWorkingDays(today, n));
  return { area: zone.area, days: zone.days, from, to };
}

export const day = (d) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

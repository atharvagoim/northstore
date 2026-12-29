// What the browser may load. vercel.json carries the same text for pages Vercel serves itself; a test keeps them equal.
export const directives = {
  'default-src': ["'self'"],
  'script-src': ["'self'", 'https://*.razorpay.com'],
  'style-src': ["'self'", "'unsafe-inline'"], // Razorpay's payment window sets its own styles
  'img-src': ["'self'", 'data:', 'blob:', 'https:'], // admins may use a picture from any https address
  'font-src': ["'self'"],
  'connect-src': ["'self'", 'https://upload.imagekit.io', 'https://*.razorpay.com'],
  'frame-src': ['https://*.razorpay.com'],
  'form-action': ["'self'", 'https://*.razorpay.com'],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'frame-ancestors': ["'self'"],
};
export const policy = Object.entries(directives).map(([name, sources]) => `${name} ${sources.join(' ')}`).join('; ');

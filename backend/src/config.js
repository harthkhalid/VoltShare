require('dotenv').config();

function num(name, fallback) {
  const v = process.env[name];
  if (v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

module.exports = {
  port: num('PORT', 4000),
  databaseUrl: process.env.DATABASE_URL || 'postgresql://voltshare:voltshare_dev_secret@localhost:5432/voltshare',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-change-me-voltshare',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173').split(',').map(s => s.trim()).filter(Boolean),
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '',
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
  stripePublishableKey: process.env.STRIPE_PUBLISHABLE_KEY || '',
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
  stripeMockMode: (process.env.STRIPE_MOCK_MODE || 'true').toLowerCase() !== 'false' || !process.env.STRIPE_SECRET_KEY,
  platformFeeBps: num('PLATFORM_FEE_BPS', 1500), // 15% platform fee, 85% to host
};

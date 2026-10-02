const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const http = require('http');
const { Server } = require('socket.io');
require('dotenv').config();

const config = require('./config');
const { prisma, checkDb } = require('./db');
const { initSocket } = require('./socket');

const authRoutes = require('./routes/auth');
const chargerRoutes = require('./routes/chargers');
const bookingRoutes = require('./routes/bookings');
const paymentRoutes = require('./routes/payments');
const reviewRoutes = require('./routes/reviews');
const geoRoutes = require('./routes/geo');
const webhookRoutes = require('./routes/webhooks');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: config.corsOrigins, methods: ['GET', 'POST', 'PATCH'] },
});
initSocket(io);

app.use(cors({ origin: config.corsOrigins, credentials: true }));
app.use(morgan('dev'));

// Stripe webhooks need raw body — mount before express.json
app.use('/api/webhooks', express.raw({ type: 'application/json' }), webhookRoutes);

app.use(express.json({ limit: '1mb' }));

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'voltshare-api', stack: 'node-express' }));
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', authRoutes);
app.use('/api/chargers', chargerRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api', geoRoutes); // /api/geocode, /api/stats

// 404
app.use((req, res) => res.status(404).json({ error: 'Not found' }));

// Error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal error' });
});

const PORT = config.port;

async function main() {
  await checkDb();
  server.listen(PORT, () => {
    console.log(`VoltShare API (node) listening on :${PORT} — mockStripe=${config.stripeMockMode}`);
  });
}

if (require.main === module) {
  main().catch((e) => {
    console.error('Failed to start:', e);
    process.exit(1);
  });
}

module.exports = { app, server, io };

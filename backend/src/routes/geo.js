const express = require('express');
const config = require('../config');
const { prisma } = require('../db');

const router = express.Router();

// Optional Google geocoding passthrough (frontend mostly uses Maps JS directly).
router.get('/geocode', async (req, res) => {
  const address = req.query.address;
  if (!address) return res.status(400).json({ error: 'address query required' });
  if (!config.googleMapsApiKey) {
    return res.status(501).json({ error: 'GOOGLE_MAPS_API_KEY not configured — enter lat/lng manually' });
  }
  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${config.googleMapsApiKey}`;
    const r = await fetch(url);
    const data = await r.json();
    if (data.status !== 'OK' || !data.results?.length) {
      return res.status(404).json({ error: 'No geocode result', status: data.status });
    }
    const top = data.results[0];
    res.json({
      formatted: top.formatted_address,
      latitude: top.geometry.location.lat,
      longitude: top.geometry.location.lng,
      raw: top,
    });
  } catch (e) {
    res.status(502).json({ error: 'Geocode failed' });
  }
});

// Public beta stats — matches the story: $8,400+ processed, 120 active users.
router.get('/stats', async (req, res) => {
  const [users, chargers, bookings, revenue] = await Promise.all([
    prisma.user.count(),
    prisma.charger.count({ where: { isActive: true } }),
    prisma.booking.count(),
    prisma.payment.aggregate({ _sum: { amountCents: true }, where: { status: 'succeeded' } }),
  ]);
  const volumeCents = revenue._sum.amountCents || 0;
  res.json({
    activeUsers: users,
    chargers,
    bookings,
    volumeCents,
    volumeDollars: Math.round(volumeCents) / 100,
  });
});

module.exports = router;

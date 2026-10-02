const express = require('express');
const { body, query, validationResult } = require('express-validator');
const { prisma } = require('../db');
const { requireAuth, requireHost } = require('../middleware/auth');
const { haversineKm, boundingBox } = require('../utils/geo');
const { emitChargerUpdated } = require('../socket');

const router = express.Router();
const CONNECTORS = ['J1772', 'CCS', 'CHAdeMO', 'Tesla', 'Type2', 'NACS'];

// GET /api/chargers/search?lat&lng&radiusKm&minKw&maxPriceKwh&connector&minRating
router.get('/search',
  query('lat').isFloat({ min: -90, max: 90 }).toFloat(),
  query('lng').isFloat({ min: -180, max: 180 }).toFloat(),
  query('radiusKm').optional().isFloat({ min: 0.5, max: 200 }).toFloat(),
  query('minKw').optional().isFloat({ min: 0 }).toFloat(),
  query('maxPriceKwh').optional().isFloat({ min: 0 }).toFloat(),
  query('connector').optional().isString(),
  query('minRating').optional().isFloat({ min: 0, max: 5 }).toFloat(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: 'Invalid search params', details: errors.array() });
    const lat = req.query.lat;
    const lng = req.query.lng;
    const radiusKm = req.query.radiusKm ?? 25;
    const box = boundingBox(lat, lng, radiusKm);

    const where = {
      isActive: true,
      latitude: { gte: box.minLat, lte: box.maxLat },
      longitude: { gte: box.minLng, lte: box.maxLng },
    };
    if (req.query.minKw) where.kwSpeed = { gte: req.query.minKw };
    if (req.query.maxPriceKwh) where.priceKwh = { lte: req.query.maxPriceKwh };
    if (req.query.connector) where.connectorType = req.query.connector;

    let chargers = await prisma.charger.findMany({
      where,
      include: { host: { select: { id: true, fullName: true } } },
      take: 200,
    });

    let out = chargers.map(c => ({ ...c, distanceKm: Math.round(haversineKm(lat, lng, c.latitude, c.longitude) * 100) / 100 }));
    out = out.filter(c => c.distanceKm <= radiusKm);
    if (req.query.minRating) out = out.filter(c => (c.avgRating ?? 0) >= req.query.minRating);
    out.sort((a, b) => a.distanceKm - b.distanceKm || a.priceKwh - b.priceKwh);

    // Attach live booking flag: any active/confirmed overlapping-now booking.
    const now = new Date();
    const ids = out.map(c => c.id);
    const busy = ids.length ? await prisma.booking.findMany({
      where: {
        chargerId: { in: ids },
        status: { in: ['confirmed', 'active'] },
        startTime: { lte: now },
        endTime: { gte: now },
      },
      select: { chargerId: true },
    }) : [];
    const busySet = new Set(busy.map(b => b.chargerId));
    out = out.map(c => ({ ...c, occupiedNow: busySet.has(c.id) }));

    res.json({ chargers: out, count: out.length, radiusKm });
  }
);

// Host: list own chargers with booking counts
router.get('/mine', requireAuth, requireHost, async (req, res) => {
  const chargers = await prisma.charger.findMany({
    where: { hostId: req.user.id },
    orderBy: { createdAt: 'desc' },
    include: { _count: { select: { bookings: true } } },
  });
  res.json({ chargers });
});

router.get('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const charger = await prisma.charger.findUnique({
    where: { id },
    include: {
      host: { select: { id: true, fullName: true } },
      bookings: { where: { status: { in: ['confirmed', 'active'] } }, orderBy: { startTime: 'asc' }, take: 10 },
    },
  });
  if (!charger) return res.status(404).json({ error: 'Charger not found' });
  const reviews = await prisma.review.findMany({ where: { chargerId: id }, orderBy: { createdAt: 'desc' }, take: 20 });
  res.json({ charger, reviews });
});

router.post('/',
  requireAuth, requireHost,
  body('name').isString().isLength({ min: 2, max: 200 }),
  body('kwSpeed').isFloat({ min: 1, max: 500 }).toFloat(),
  body('priceKwh').isFloat({ min: 0.01, max: 5 }).toFloat(),
  body('latitude').isFloat({ min: -90, max: 90 }).toFloat(),
  body('longitude').isFloat({ min: -180, max: 180 }).toFloat(),
  body('connectorType').optional().isString(),
  body('chargerType').optional().isString(),
  body('priceHour').optional().isFloat({ min: 0 }).toFloat(),
  body('address').optional().isString(),
  body('city').optional().isString(),
  body('description').optional().isString(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: 'Validation failed', details: errors.array() });
    const b = req.body;
    const charger = await prisma.charger.create({
      data: {
        hostId: req.user.id,
        name: b.name,
        description: b.description || '',
        chargerType: b.chargerType || 'level2',
        kwSpeed: b.kwSpeed,
        connectorType: CONNECTORS.includes(b.connectorType) ? b.connectorType : 'J1772',
        latitude: b.latitude,
        longitude: b.longitude,
        address: b.address || '',
        city: b.city || '',
        country: b.country || 'USA',
        priceKwh: b.priceKwh,
        priceHour: b.priceHour || 0,
        liveStatus: 'available',
      },
    });
    emitChargerUpdated({ ...charger, distanceKm: null });
    res.status(201).json({ charger });
  }
);

router.patch('/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const existing = await prisma.charger.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ error: 'Charger not found' });
  if (existing.hostId !== req.user.id && !req.user.isAdmin) return res.status(403).json({ error: 'Not your charger' });
  const allowed = ['name', 'description', 'kwSpeed', 'priceKwh', 'priceHour', 'liveStatus', 'isActive', 'address', 'city', 'connectorType', 'chargerType'];
  const data = {};
  for (const k of allowed) if (req.body[k] !== undefined) data[k] = req.body[k];
  if (data.liveStatus && !['available', 'busy', 'offline'].includes(data.liveStatus)) {
    return res.status(400).json({ error: 'Invalid liveStatus' });
  }
  const charger = await prisma.charger.update({ where: { id }, data });
  emitChargerUpdated(charger);
  res.json({ charger });
});

router.delete('/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const existing = await prisma.charger.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ error: 'Charger not found' });
  if (existing.hostId !== req.user.id && !req.user.isAdmin) return res.status(403).json({ error: 'Not your charger' });
  await prisma.charger.delete({ where: { id } });
  res.json({ ok: true });
});

// Host pushes realtime availability
router.post('/:id/availability', requireAuth,
  body('liveStatus').isIn(['available', 'busy', 'offline']),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: 'Invalid status', details: errors.array() });
    const id = Number(req.params.id);
    const existing = await prisma.charger.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Charger not found' });
    if (existing.hostId !== req.user.id && !req.user.isAdmin) return res.status(403).json({ error: 'Not your charger' });
    const charger = await prisma.charger.update({ where: { id }, data: { liveStatus: req.body.liveStatus } });
    emitChargerUpdated(charger);
    res.json({ charger });
  }
);

module.exports = router;

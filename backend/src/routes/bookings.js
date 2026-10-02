const express = require('express');
const { body, validationResult } = require('express-validator');
const { prisma } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { estimateBooking, splitPlatformFee } = require('../utils/geo');
const { emitBookingUpdated, emitChargerUpdated } = require('../socket');
const { createBookingPaymentIntent } = require('../services/stripe');
const config = require('../config');

const router = express.Router();

async function hasOverlap(chargerId, start, end, excludeId) {
  return prisma.booking.findFirst({
    where: {
      chargerId,
      status: { in: ['pending', 'confirmed', 'active'] },
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
      AND: [{ startTime: { lt: end } }, { endTime: { gt: start } }],
    },
  });
}

// POST /api/bookings — driver books a slot; creates Payment row + Stripe PI (or mock).
router.post('/',
  requireAuth,
  body('chargerId').isInt().toInt(),
  body('startTime').isISO8601(),
  body('endTime').isISO8601(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: 'Validation failed', details: errors.array() });
    const { chargerId, startTime, endTime } = req.body;
    const start = new Date(startTime);
    const end = new Date(endTime);
    if (!(end > start)) return res.status(400).json({ error: 'endTime must be after startTime' });
    if (start < new Date(Date.now() - 5 * 60 * 1000)) return res.status(400).json({ error: 'startTime is in the past' });

    const charger = await prisma.charger.findUnique({ include: { host: true }, where: { id: chargerId } });
    if (!charger || !charger.isActive) return res.status(404).json({ error: 'Charger unavailable' });
    if (charger.liveStatus === 'offline') return res.status(409).json({ error: 'Charger is offline' });
    if (charger.hostId === req.user.id) return res.status(400).json({ error: 'Cannot book your own charger' });

    const overlap = await hasOverlap(chargerId, start, end);
    if (overlap) return res.status(409).json({ error: 'Slot overlaps an existing booking' });

    const est = estimateBooking(charger, start, end);
    const booking = await prisma.booking.create({
      data: {
        chargerId,
        driverId: req.user.id,
        startTime: start,
        endTime: end,
        status: 'confirmed',
        totalKwh: est.kwh,
        totalCostCents: est.amountCents,
      },
      include: { charger: true },
    });

    const pi = await createBookingPaymentIntent({
      amountCents: est.amountCents,
      bookingId: booking.id,
      driverEmail: req.user.email,
      hostStripeAccountId: charger.host.stripeAccountId || null,
    });

    const payment = await prisma.payment.create({
      data: {
        bookingId: booking.id,
        driverId: req.user.id,
        amountCents: est.amountCents,
        stripePaymentIntentId: pi.paymentIntentId,
        status: 'requires_payment',
      },
    });

    emitBookingUpdated(booking);
    res.status(201).json({
      booking,
      estimate: est,
      payment: { id: payment.id, clientSecret: pi.clientSecret, mock: pi.mock, publishableKey: config.stripePublishableKey },
    });
  }
);

// GET /api/bookings/mine?role=driver|host
router.get('/mine', requireAuth, async (req, res) => {
  const role = req.query.role || 'all';
  const driverWhere = { driverId: req.user.id };
  const hostWhere = { charger: { hostId: req.user.id } };
  let where = { OR: [driverWhere, hostWhere] };
  if (role === 'driver') where = driverWhere;
  if (role === 'host') where = hostWhere;
  const bookings = await prisma.booking.findMany({
    where,
    include: { charger: true, payment: true, payout: true },
    orderBy: { startTime: 'desc' },
    take: 100,
  });
  res.json({ bookings });
});

router.get('/:id', requireAuth, async (req, res) => {
  const booking = await prisma.booking.findUnique({
    where: { id: Number(req.params.id) },
    include: { charger: true, payment: true, payout: true },
  });
  if (!booking) return res.status(404).json({ error: 'Booking not found' });
  const isParty = booking.driverId === req.user.id || booking.charger.hostId === req.user.id || req.user.isAdmin;
  // need hostId: fetch charger hostId
  const charger = await prisma.charger.findUnique({ where: { id: booking.chargerId }, select: { hostId: true } });
  if (!(booking.driverId === req.user.id || charger.hostId === req.user.id || req.user.isAdmin)) {
    return res.status(403).json({ error: 'Not your booking' });
  }
  res.json({ booking });
});

// Driver/host starts live session within window
router.post('/:id/start', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const booking = await prisma.booking.findUnique({ where: { id }, include: { charger: true } });
  if (!booking) return res.status(404).json({ error: 'Booking not found' });
  if (booking.driverId !== req.user.id && !req.user.isAdmin) return res.status(403).json({ error: 'Only driver can start' });
  if (!['confirmed', 'pending'].includes(booking.status)) return res.status(400).json({ error: `Cannot start from ${booking.status}` });
  const updated = await prisma.booking.update({ where: { id }, data: { status: 'active' } });
  const charger = await prisma.charger.update({ where: { id: booking.chargerId }, data: { liveStatus: 'busy' } });
  emitBookingUpdated(updated);
  emitChargerUpdated(charger);
  res.json({ booking: updated });
});

// Complete session: capture payment (mock or real webhook will confirm), create host payout 85%.
router.post('/:id/complete', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const booking = await prisma.booking.findUnique({ where: { id }, include: { charger: { include: { host: true } }, payment: true } });
  if (!booking) return res.status(404).json({ error: 'Booking not found' });
  const isDriver = booking.driverId === req.user.id;
  const isHost = booking.charger.hostId === req.user.id;
  if (!(isDriver || isHost || req.user.isAdmin)) return res.status(403).json({ error: 'Not your booking' });
  if (!['active', 'confirmed'].includes(booking.status)) return res.status(400).json({ error: `Cannot complete from ${booking.status}` });

  const amountCents = booking.totalCostCents || 0;
  const { hostPayoutCents } = splitPlatformFee(amountCents, config.platformFeeBps);

  const updated = await prisma.booking.update({ where: { id }, data: { status: 'completed' } });
  if (booking.payment) {
    await prisma.payment.update({ where: { id: booking.payment.id }, data: { status: 'succeeded' } });
  }
  let payout = null;
  if (amountCents > 0) {
    payout = await prisma.payout.upsert({
      where: { bookingId: id },
      create: { hostId: booking.charger.hostId, bookingId: id, amountCents: hostPayoutCents, status: config.stripeMockMode ? 'paid' : 'pending' },
      update: { amountCents: hostPayoutCents },
    });
  }
  const charger = await prisma.charger.update({ where: { id: booking.chargerId }, data: { liveStatus: 'available' } });
  emitBookingUpdated(updated);
  emitChargerUpdated(charger);
  res.json({ booking: updated, payout });
});

router.post('/:id/cancel', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const booking = await prisma.booking.findUnique({ where: { id } });
  if (!booking) return res.status(404).json({ error: 'Booking not found' });
  const charger = await prisma.charger.findUnique({ where: { id: booking.chargerId }, select: { hostId: true } });
  if (!(booking.driverId === req.user.id || charger.hostId === req.user.id || req.user.isAdmin)) {
    return res.status(403).json({ error: 'Not your booking' });
  }
  if (['completed', 'cancelled'].includes(booking.status)) return res.status(400).json({ error: `Already ${booking.status}` });
  const updated = await prisma.booking.update({ where: { id }, data: { status: 'cancelled' } });
  emitBookingUpdated(updated);
  res.json({ booking: updated });
});

module.exports = router;

const express = require('express');
const { body, validationResult } = require('express-validator');
const { prisma } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/',
  requireAuth,
  body('bookingId').isInt().toInt(),
  body('rating').isInt({ min: 1, max: 5 }).toInt(),
  body('comment').optional().isString(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: 'Validation failed', details: errors.array() });
    const { bookingId, rating, comment = '' } = req.body;
    const booking = await prisma.booking.findUnique({ where: { id: bookingId }, include: { charger: true } });
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    if (booking.status !== 'completed') return res.status(400).json({ error: 'Can only review completed sessions' });
    const charger = await prisma.charger.findUnique({ where: { id: booking.chargerId } });
    const isParty = booking.driverId === req.user.id || charger.hostId === req.user.id;
    if (!isParty && !req.user.isAdmin) return res.status(403).json({ error: 'Not your session' });

    const existing = await prisma.review.findUnique({ where: { bookingId } });
    if (existing) return res.status(409).json({ error: 'Already reviewed' });

    const review = await prisma.review.create({
      data: { bookingId, chargerId: booking.chargerId, authorId: req.user.id, rating, comment },
    });

    // Recompute charger aggregate
    const agg = await prisma.review.aggregate({ where: { chargerId: booking.chargerId }, _avg: { rating: true }, _count: true });
    await prisma.charger.update({
      where: { id: booking.chargerId },
      data: { avgRating: agg._avg.rating, ratingCount: agg._count },
    });

    res.status(201).json({ review });
  }
);

router.get('/charger/:id', async (req, res) => {
  const reviews = await prisma.review.findMany({
    where: { chargerId: Number(req.params.id) },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json({ reviews });
});

module.exports = router;

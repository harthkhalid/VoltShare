const express = require('express');
const { prisma } = require('../db');
const { requireAuth, requireHost } = require('../middleware/auth');
const { createConnectAccount, isMock } = require('../services/stripe');
const config = require('../config');

const router = express.Router();

// Host Stripe Connect onboarding
router.post('/connect/onboard', requireAuth, requireHost, async (req, res) => {
  const refreshUrl = `${config.frontendUrl}/earnings?onboard=refresh`;
  const returnUrl = `${config.frontendUrl}/earnings?onboard=done`;
  const result = await createConnectAccount(req.user, refreshUrl, returnUrl);
  if (result.accountId && result.accountId !== req.user.stripeAccountId) {
    await prisma.user.update({ where: { id: req.user.id }, data: { stripeAccountId: result.accountId } });
  }
  res.json({ mock: result.mock, accountId: result.accountId, onboardingUrl: result.onboardingUrl, publishableKey: config.stripePublishableKey });
});

router.get('/connect/status', requireAuth, async (req, res) => {
  const me = await prisma.user.findUnique({ where: { id: req.user.id } });
  res.json({
    mock: isMock(),
    accountId: me.stripeAccountId,
    onboarded: Boolean(me.stripeAccountId),
    publishableKey: config.stripePublishableKey,
  });
});

// Driver: my charges
router.get('/mine', requireAuth, async (req, res) => {
  const payments = await prisma.payment.findMany({
    where: { driverId: req.user.id },
    include: { booking: { include: { charger: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  res.json({ payments });
});

// Host: my payouts (85% share)
router.get('/payouts/mine', requireAuth, async (req, res) => {
  const payouts = await prisma.payout.findMany({
    where: { hostId: req.user.id },
    include: { booking: { include: { charger: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  const totalCents = payouts.filter(p => p.status === 'paid').reduce((s, p) => s + p.amountCents, 0);
  res.json({ payouts, totalCents, totalDollars: Math.round(totalCents) / 100 });
});

module.exports = router;

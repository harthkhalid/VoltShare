const express = require('express');
const config = require('../config');
const { prisma } = require('../db');
const { stripe } = require('../services/stripe');

const router = express.Router();

// Stripe webhook — raw body required (mounted with express.raw in index.js).
router.post('/stripe', async (req, res) => {
  if (!stripe) return res.json({ received: true, mock: true });
  const sig = req.headers['stripe-signature'];
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, config.stripeWebhookSecret);
  } catch (e) {
    return res.status(400).send(`Webhook error: ${e.message}`);
  }
  if (event.type === 'payment_intent.succeeded') {
    const pi = event.data.object;
    await prisma.payment.updateMany({
      where: { stripePaymentIntentId: pi.id },
      data: { status: 'succeeded' },
    });
  } else if (event.type === 'payment_intent.payment_failed') {
    const pi = event.data.object;
    await prisma.payment.updateMany({
      where: { stripePaymentIntentId: pi.id },
      data: { status: 'failed' },
    });
  }
  res.json({ received: true });
});

module.exports = router;

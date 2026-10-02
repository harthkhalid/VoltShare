const config = require('../config');

let stripe = null;
if (!config.stripeMockMode && config.stripeSecretKey) {
  stripe = require('stripe')(config.stripeSecretKey);
}

const isMock = () => !stripe;

function mockId(prefix) {
  return `${prefix}_mock_${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

// Host onboarding: real Stripe Express account or deterministic mock.
async function createConnectAccount(user, refreshUrl, returnUrl) {
  if (isMock()) {
    return {
      mock: true,
      accountId: user.stripeAccountId || mockId('acct'),
      onboardingUrl: `${refreshUrl}?mock_onboard=1&account=${user.stripeAccountId || 'acct_mock'}`,
    };
  }
  let accountId = user.stripeAccountId;
  if (!accountId) {
    const acct = await stripe.accounts.create({
      type: 'express',
      country: 'US',
      email: user.email,
      metadata: { voltshareUserId: String(user.id) },
    });
    accountId = acct.id;
  }
  const link = await stripe.accountLinks.create({
    account: accountId,
    refresh_url: refreshUrl,
    return_url: returnUrl,
    type: 'account_onboarding',
  });
  return { mock: false, accountId, onboardingUrl: link.url };
}

// Driver charge: PaymentIntent with application fee + transfer to host (destination charges).
async function createBookingPaymentIntent({ amountCents, currency = 'usd', hostStripeAccountId, bookingId, driverEmail }) {
  if (isMock()) {
    return {
      mock: true,
      paymentIntentId: mockId('pi'),
      clientSecret: `${mockId('pi')}_secret_mock`,
    };
  }
  const { platformFeeBps } = require('../config');
  const fee = Math.round((amountCents * platformFeeBps) / 10000);
  const params = {
    amount: amountCents,
    currency,
    receipt_email: driverEmail,
    metadata: { voltshareBookingId: String(bookingId) },
    automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
  };
  if (hostStripeAccountId) {
    params.application_fee_amount = fee;
    params.transfer_data = { destination: hostStripeAccountId };
  }
  const pi = await stripe.paymentIntents.create(params);
  return { mock: false, paymentIntentId: pi.id, clientSecret: pi.client_secret };
}

module.exports = { stripe, isMock, createConnectAccount, createBookingPaymentIntent };

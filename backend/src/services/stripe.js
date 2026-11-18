const env = require('../config/env');
const AppError = require('../utils/AppError');

let client = null;
const stripe = () => {
  if (!env.STRIPE_SECRET_KEY) throw new AppError(503, 'PAYMENTS_UNAVAILABLE', 'Payments are not configured');
  if (!client) client = require('stripe')(env.STRIPE_SECRET_KEY);
  return client;
};

// Platform fee in minor units (cents). Default 6%.
const feeAmount = (amountMinor) => Math.round((amountMinor * env.PLATFORM_FEE_PERCENT) / 100);

// Money model: destination charges. The customer pays the platform; Stripe transfers the rest to the creator.
const createConnectAccount = ({ email, country }) =>
  stripe().accounts.create({ type: 'express', email, ...(country && { country }), capabilities: { transfers: { requested: true } } });

const createAccountLink = (accountId, { refreshUrl, returnUrl }) =>
  stripe().accountLinks.create({ account: accountId, refresh_url: refreshUrl, return_url: returnUrl, type: 'account_onboarding' });

const createTierPrice = async ({ name, amountMinor, currency, interval = 'month' }) => {
  const product = await stripe().products.create({ name });
  const price = await stripe().prices.create({ product: product.id, unit_amount: amountMinor, currency, recurring: { interval } });
  return { productId: product.id, priceId: price.id };
};
const archivePrice = (priceId) => stripe().prices.update(priceId, { active: false });

const createSubscriptionCheckout = ({ priceId, destination, customerEmail, successUrl, cancelUrl, metadata }) =>
  stripe().checkout.sessions.create({
    mode: 'subscription', line_items: [{ price: priceId, quantity: 1 }], customer_email: customerEmail,
    subscription_data: { application_fee_percent: env.PLATFORM_FEE_PERCENT, transfer_data: { destination }, metadata },
    success_url: successUrl, cancel_url: cancelUrl, metadata,
  });

const createTipCheckout = ({ amountMinor, currency, destination, creatorName, customerEmail, successUrl, cancelUrl, metadata }) =>
  stripe().checkout.sessions.create({
    mode: 'payment', customer_email: customerEmail,
    line_items: [{ quantity: 1, price_data: { currency, unit_amount: amountMinor, product_data: { name: `Tip for ${creatorName}` } } }],
    payment_intent_data: { application_fee_amount: feeAmount(amountMinor), transfer_data: { destination }, metadata },
    success_url: successUrl, cancel_url: cancelUrl, metadata,
  });

const constructWebhookEvent = (rawBody, signature) => {
  if (!env.STRIPE_WEBHOOK_SECRET) throw new AppError(503, 'PAYMENTS_UNAVAILABLE', 'Webhook secret not configured');
  return stripe().webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
};

module.exports = {
  stripe, feeAmount, createConnectAccount, createAccountLink, createTierPrice, archivePrice,
  createSubscriptionCheckout, createTipCheckout, constructWebhookEvent,
};

const router = require('express').Router();
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requireVerifiedEmail } = require('../../middleware/guards');
const rate = require('../../middleware/rateLimit');
const openapi = require('../../utils/openapi');
const AppError = require('../../utils/AppError');
const stripeSvc = require('../../services/stripe');
const { enabled } = require('../../services/stripeEnabled');
const schema = require('./payments.schema');

const ensureEnabled = (req, res, next) => {
  if (!enabled()) return next(new AppError(503, 'PAYMENTS_UNAVAILABLE', 'Stripe payments are not enabled'));
  return next();
};

router.get('/stripe/config', asyncHandler(async (req, res) => {
  res.json({ data: { enabled: enabled(), provider: enabled() ? 'stripe' : 'mock', currency: 'myr' } });
}));

router.post('/stripe/connect/onboard', requireAuth, requireVerifiedEmail, rate.strict, ensureEnabled, validate(schema.connectOnboard), asyncHandler(async (req, res) => {
  const account = await stripeSvc.createConnectAccount({ email: req.user.email, country: req.body.country });
  const link = await stripeSvc.createAccountLink(account.id, { refreshUrl: req.body.refreshUrl, returnUrl: req.body.returnUrl });
  res.status(201).json({ data: { accountId: account.id, url: link.url, expiresAt: link.expires_at } });
}));

router.post('/stripe/checkout/tip', requireAuth, requireVerifiedEmail, rate.strict, ensureEnabled, validate(schema.tipCheckout), asyncHandler(async (req, res) => {
  const session = await stripeSvc.createTipCheckout({
    amountMinor: req.body.amountMinor,
    currency: req.body.currency,
    destination: req.body.destination,
    creatorName: req.body.creatorName,
    customerEmail: req.user.email,
    successUrl: req.body.successUrl,
    cancelUrl: req.body.cancelUrl,
    metadata: { userId: String(req.user.id), kind: 'tip' },
  });
  res.status(201).json({ data: { id: session.id, url: session.url } });
}));

const reg = (method, path, summary, request, auth = true) => openapi.register({ method, path, tag: 'payments', summary, auth, request });
reg('get', '/payments/stripe/config', 'Stripe opt-in config', undefined, false);
reg('post', '/payments/stripe/connect/onboard', 'Create Stripe Connect onboarding link', schema.connectOnboard);
reg('post', '/payments/stripe/checkout/tip', 'Create Stripe tip checkout session', schema.tipCheckout);

module.exports = router;

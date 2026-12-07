const express = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const stripeSvc = require('../../services/stripe');
const stripeEnabled = require('../../services/stripeEnabled');
const events = require('../../services/events');
const { redis } = require('../../services/cache');

const router = express.Router();

// Mounted in app.js BEFORE express.json(): the signature check needs the raw bytes.
// Verified events are re-emitted as 'stripe.<type>' (e.g. 'stripe.checkout.session.completed'),
// so the payments module only has to listen, and this file never changes.
router.post('/', express.raw({ type: 'application/json' }), asyncHandler(async (req, res) => {
  if (!stripeEnabled.enabled()) return res.status(503).json({ error: { code: 'PAYMENTS_UNAVAILABLE', message: 'Stripe payments are not enabled' } });
  let event;
  try {
    event = stripeSvc.constructWebhookEvent(req.body, req.headers['stripe-signature']);
  } catch (err) {
    if (err.status) throw err; // not configured
    return res.status(400).json({ error: { code: 'BAD_SIGNATURE', message: 'Invalid signature' } });
  }
  // Stripe retries; handle each event id once.
  const first = await redis.set(`stripe:evt:${event.id}`, '1', 'EX', 7 * 86400, 'NX');
  if (!first) return res.json({ received: true, duplicate: true });
  events.emit(`stripe.${event.type}`, event.data.object, event);
  res.json({ received: true });
}));

module.exports = router;

const env = require('../config/env');

const enabled = () => {
  if (String(env.STRIPE_ENABLED || 'false').toLowerCase() === 'true') return true;
  return Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET);
};

module.exports = { enabled };

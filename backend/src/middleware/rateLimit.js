const rateLimit = require('express-rate-limit');

const devBypass = (req) => process.env.NODE_ENV !== 'production' && req.get('x-dev-bypass') === '1';

const make = (windowMs, limit) =>
  rateLimit({
    windowMs, limit, standardHeaders: true, legacyHeaders: false,
    skip: (req) => process.env.NODE_ENV === 'test' || devBypass(req),
    handler: (req, res) =>
      res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests', requestId: req.id } }),
  });

module.exports = {
  general: make(60_000, 300),
  auth: make(15 * 60_000, 20),
  quote: make(60_000, 60),
  strict: make(60_000, 10),
};

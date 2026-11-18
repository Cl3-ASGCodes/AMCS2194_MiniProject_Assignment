const rateLimit = require('express-rate-limit');

const make = (windowMs, limit) =>
  rateLimit({
    windowMs, limit, standardHeaders: true, legacyHeaders: false,
    handler: (req, res) =>
      res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests', requestId: req.id } }),
  });

module.exports = {
  general: make(60_000, 300),
  auth: make(15 * 60_000, 20),
  strict: make(60_000, 10),
};

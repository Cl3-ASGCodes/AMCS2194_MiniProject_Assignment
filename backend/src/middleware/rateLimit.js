const rateLimit = require('express-rate-limit');

const devBypass = (req) => process.env.NODE_ENV !== 'production' && req.get('x-dev-bypass') === '1';

let store;
const getStore = () => {
  if (store !== undefined) return store;
  if (process.env.NODE_ENV === 'test') { store = undefined; return store; }
  if (String(process.env.RATE_LIMIT_REDIS || 'true').toLowerCase() === 'false') { store = undefined; return store; }
  try {
    const { RedisStore } = require('rate-limit-redis');
    const Redis = require('ioredis');
    const env = require('../config/env');
    const client = new Redis(env.REDIS_URL, { ...(env.REDIS_PASSWORD ? { password: env.REDIS_PASSWORD } : {}), maxRetriesPerRequest: 1, enableOfflineQueue: false });
    client.on('error', () => {});
    store = new RedisStore({ sendCommand: (...args) => client.call(...args) });
  } catch (_) {
    store = undefined;
  }
  return store;
};

const make = (windowMs, limit) =>
  rateLimit({
    windowMs, limit, standardHeaders: true, legacyHeaders: false,
    ...(getStore() ? { store: getStore() } : {}),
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

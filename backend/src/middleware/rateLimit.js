const rateLimit = require('express-rate-limit');
const logger = require('../utils/logger');

const devBypass = (req) => process.env.NODE_ENV !== 'production' && req.get('x-dev-bypass') === '1';

const useRedis = () =>
  process.env.NODE_ENV !== 'test' &&
  String(process.env.RATE_LIMIT_REDIS || 'true').toLowerCase() !== 'false';

let client;
let redisWarned = false;
const getClient = () => {
  if (client !== undefined) return client;
  try {
    const Redis = require('ioredis');
    const env = require('../config/env');
    // Keep the offline queue enabled: RedisStore issues a SCRIPT LOAD from its
    // constructor, which must be allowed to wait for the connection to open.
    client = new Redis(env.REDIS_URL, {
      ...(env.REDIS_PASSWORD ? { password: env.REDIS_PASSWORD } : {}),
      maxRetriesPerRequest: 1,
    });
    client.on('error', (err) => {
      if (redisWarned) return;
      redisWarned = true;
      logger.warn('rate limit redis unavailable', { err: err.message });
    });
  } catch (err) {
    logger.warn('rate limit redis unavailable', { err: err.message });
    client = null;
  }
  return client;
};

const createStore = (name) => {
  if (!useRedis()) return undefined;
  try {
    const { RedisStore } = require('rate-limit-redis');
    const redis = getClient();
    if (!redis) return undefined;
    // express-rate-limit requires a distinct Store (and key prefix) per limiter.
    return new RedisStore({
      sendCommand: (...args) => redis.call(...args),
      prefix: `rl:${name}:`,
    });
  } catch (err) {
    logger.warn('rate limit store unavailable', { err: err.message });
    return undefined;
  }
};

const make = (name, windowMs, limit) => {
  const store = createStore(name);
  return rateLimit({
    windowMs, limit, standardHeaders: true, legacyHeaders: false,
    ...(store ? { store } : {}),
    skip: (req) => process.env.NODE_ENV === 'test' || devBypass(req),
    handler: (req, res) =>
      res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests', requestId: req.id } }),
  });
};

module.exports = {
  general: make('general', 60_000, 300),
  auth: make('auth', 15 * 60_000, 20),
  quote: make('quote', 60_000, 60),
  strict: make('strict', 60_000, 10),
};

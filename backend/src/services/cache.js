const IORedis = require('ioredis');
const env = require('../config/env');
const logger = require('../utils/logger');

// Shared client for cache / locks. lazyConnect: connects on first command (keeps tests quiet).
const baseOptions = () => ({ ...(env.REDIS_PASSWORD && { password: env.REDIS_PASSWORD }) });

const redis = new IORedis(env.REDIS_URL, { ...baseOptions(), maxRetriesPerRequest: 2, lazyConnect: true });
redis.on('error', (e) => logger.error('redis', { err: e.message }));

// BullMQ and Socket.io need their own connections (BullMQ requires maxRetriesPerRequest: null).
// Every connection gets an error handler: without one, a Redis problem crashes the whole process.
const createConnection = () => {
  const c = new IORedis(env.REDIS_URL, { ...baseOptions(), maxRetriesPerRequest: null });
  c.on('error', (e) => logger.error('redis connection', { err: e.message }));
  return c;
};

const getJSON = async (key) => {
  const v = await redis.get(key);
  return v ? JSON.parse(v) : null;
};
const setJSON = (key, value, ttlSeconds) =>
  ttlSeconds ? redis.set(key, JSON.stringify(value), 'EX', ttlSeconds) : redis.set(key, JSON.stringify(value));
const del = (...keys) => (keys.length ? redis.del(...keys) : 0);

// Read-through cache. If Redis is down the loader still runs, so cache never breaks a request.
const wrap = async (key, ttlSeconds, loader) => {
  try {
    const hit = await getJSON(key);
    if (hit !== null) return hit;
  } catch (_) { /* fall through */ }
  const value = await loader();
  if (value !== undefined && value !== null) setJSON(key, value, ttlSeconds).catch(() => {});
  return value;
};

const invalidate = async (patterns) => {
  try {
    const keys = [];
    for (const pattern of patterns) keys.push(...await redis.keys(pattern));
    if (keys.length) await del(...[...new Set(keys)]);
  } catch (error) { void error; }
};

const invalidateContentCache = () => invalidate([
  'http:*:*feed*',
  'http:*:*posts*',
  'http:*:*creators/*/posts*',
]);

module.exports = { redis, createConnection, getJSON, setJSON, del, wrap, invalidate, invalidateContentCache };

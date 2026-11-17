const cache = require('../services/cache');

// Cache public GET responses in Redis. Anonymous requests only: anything with a logged-in user is never cached.
// router.get('/', cacheResponse(60), handler)   -> adds X-Cache: HIT | MISS
// Invalidate with cache.del(...) or by keeping ttl short.
module.exports = (ttlSeconds = 60) => async (req, res, next) => {
  if (req.method !== 'GET' || req.user) return next();
  const key = `http:${req.locale || 'en'}:${req.originalUrl}`;
  try {
    const hit = await cache.getJSON(key);
    if (hit) { res.set('X-Cache', 'HIT'); return res.status(200).json(hit); }
  } catch (_) { return next(); } // Redis down: skip caching, still serve
  res.set('X-Cache', 'MISS');
  const json = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode === 200) cache.setJSON(key, body, ttlSeconds).catch(() => {});
    return json(body);
  };
  next();
};

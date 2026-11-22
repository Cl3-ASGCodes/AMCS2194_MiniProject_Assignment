const cache = require('../services/cache');

const isLockedBody = (body) => {
  if (!body || !body.data) return false;
  const entries = Array.isArray(body.data) ? body.data : [body.data];
  return entries.some((entry) => entry && (entry.locked || entry.post?.locked));
};

module.exports = (ttlSeconds = 60) => async (req, res, next) => {
  res.set('Vary', 'Authorization');
  if (req.user) {
    res.set('Cache-Control', 'private, no-store');
    return next();
  }
  const key = `http:${req.locale || 'en'}:${req.originalUrl}`;
  try {
    const hit = await cache.getJSON(key);
    if (hit) { res.set('X-Cache', 'HIT'); return res.status(200).json(hit); }
  } catch (_) { return next(); }
  res.set('X-Cache', 'MISS');
  const json = res.json.bind(res);
  res.json = (body) => {
    if (isLockedBody(body)) {
      res.set('Cache-Control', 'private, no-store');
      return json(body);
    }
    if (res.statusCode === 200) cache.setJSON(key, body, ttlSeconds).catch(() => {});
    return json(body);
  };
  next();
};

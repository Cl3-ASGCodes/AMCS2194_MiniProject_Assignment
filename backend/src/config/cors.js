const env = require('./env');

// CORS_ORIGIN may hold a comma-separated list (EC2 app, public DNS, S3 fallback).
// FRONTEND_URL is still used for links/emails, so keep the two concerns separate.
const origins = String(env.CORS_ORIGIN || env.FRONTEND_URL || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const origin = (requestOrigin, callback) => {
  if (!requestOrigin || origins.length === 0 || origins.includes(requestOrigin)) return callback(null, true);
  return callback(null, false);
};

module.exports = { origins, origin };

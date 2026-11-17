// Uses geoip-lite (offline database) when installed; otherwise returns null and callers fall back to headers.
let lookup = null;
try { lookup = require('geoip-lite').lookup; } catch (_) { /* optional */ }

const PRIVATE = /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc|fd)/i;

exports.country = (ip) => {
  if (!ip || !lookup) return null;
  const clean = String(ip).replace(/^::ffff:/, '');
  if (PRIVATE.test(clean)) return null;
  return lookup(clean)?.country || null;
};

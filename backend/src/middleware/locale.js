const geoip = require('../services/geoip');
const SUPPORTED = ['en', 'ms', 'zh', 'ja'];

// req.locale: ?lang= > Accept-Language > en   (users module can override with the saved language setting)
// req.country: CDN/proxy header first, then offline GeoIP lookup, else null
module.exports = (req, res, next) => {
  const fromHeader = (req.headers['accept-language'] || '')
    .split(',').map((s) => s.trim().slice(0, 2).toLowerCase()).find((l) => SUPPORTED.includes(l));
  const q = String(req.query.lang || '').toLowerCase();
  req.locale = SUPPORTED.includes(q) ? q : fromHeader || 'en';
  const hdr = (req.headers['cf-ipcountry'] || req.headers['x-country'] || '').toString().toUpperCase();
  req.country = (/^[A-Z]{2}$/.test(hdr) && hdr) || geoip.country(req.ip) || null;
  next();
};

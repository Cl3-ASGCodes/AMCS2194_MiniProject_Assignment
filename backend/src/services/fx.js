const env = require('../config/env');
const cache = require('./cache');
const AppError = require('../utils/AppError');

const KEY = 'fx:rates:USD';
const STALE_KEY = 'fx:rates:USD:stale'; // no TTL: last known good rates if the provider is down

const refresh = async () => {
  const res = await fetch(env.FX_API_URL);
  if (!res.ok) throw new Error(`FX provider returned ${res.status}`);
  const body = await res.json();
  if (!body.rates) throw new Error('FX provider response had no rates');
  await cache.setJSON(KEY, body.rates, 12 * 3600);
  await cache.setJSON(STALE_KEY, body.rates);
  return body.rates;
};

const getRates = async () => {
  try {
    const hit = await cache.getJSON(KEY);
    if (hit) return hit;
    return await refresh();
  } catch (_) {
    const stale = await cache.getJSON(STALE_KEY).catch(() => null);
    if (stale) return stale;
    throw new AppError(503, 'FX_UNAVAILABLE', 'Exchange rates unavailable');
  }
};

// Returns a float: for money, round to the target currency's minor unit at the call site.
const convert = async (amount, from, to) => {
  if (from === to) return amount;
  const rates = await getRates();
  if (!rates[from] || !rates[to]) throw AppError.badRequest(`Unsupported currency: ${!rates[from] ? from : to}`);
  return (amount / rates[from]) * rates[to];
};

module.exports = { refresh, getRates, convert };

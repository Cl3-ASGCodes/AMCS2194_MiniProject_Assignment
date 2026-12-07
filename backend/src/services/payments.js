const crypto = require('crypto');
const fx = require('./fx');
const stripe = require('./stripe');
const AppError = require('../utils/AppError');

const CURRENCIES = ['MYR', 'USD', 'SGD', 'JPY', 'EUR'];
const ZERO_DECIMAL = new Set(['JPY']);

const normalizeCurrency = (value, fallback = 'MYR') => {
  const code = String(value || fallback).trim().toUpperCase();
  if (!CURRENCIES.includes(code)) throw new AppError(422, 'UNSUPPORTED_CURRENCY', `Unsupported currency: ${code}`);
  return code;
};

const pickRoute = ({ country, currency }) => {
  const c = String(country || '').trim().toUpperCase();
  if (currency === 'MYR' || c === 'MY') return 'local-my';
  if (['SG', 'JP', 'CN', 'HK', 'KR', 'TW', 'AU', 'TH', 'ID', 'PH', 'VN', 'IN'].includes(c)
    || ['SGD', 'JPY'].includes(currency)) return 'apac';
  return 'global';
};

const toMinor = (amount, currency) => Math.round(Number(amount) * (ZERO_DECIMAL.has(currency) ? 1 : 100));
const fromMinor = (amount, currency) => Number(amount) / (ZERO_DECIMAL.has(currency) ? 1 : 100);
const roundMoney = (amount) => Math.round(Number(amount) * 100) / 100;

// quote() never talks to a payment gateway. It only resolves the base amount and fee.
const quote = async ({ amount, currency = 'MYR', sourceCurrency, country }) => {
  const target = normalizeCurrency(currency);
  const source = normalizeCurrency(sourceCurrency || target);
  const value = Number(amount);
  if (!Number.isFinite(value) || value < 0) throw AppError.badRequest('amount must be >= 0');

  let base = roundMoney(value);
  if (source !== 'MYR') base = roundMoney(await fx.convert(value, source, 'MYR'));
  let charged = base;
  if (target !== 'MYR') charged = roundMoney(await fx.convert(base, 'MYR', target));

  const feeMinor = stripe.feeAmount(toMinor(base, 'MYR'));
  return {
    amountBaseMYR: base,
    platformFeeMYR: fromMinor(feeMinor, 'MYR'),
    amountCharged: charged,
    currency: target,
    route: pickRoute({ country, currency: target }),
  };
};

// Mock-first synchronous charge. Failure is deterministic: a base amount ending in .13,
// or the optional fail flag used by the dev tester and Jest tests.
const charge = async ({ amount, currency, sourceCurrency, country, userId, description, fail = false }) => {
  const q = await quote({ amount, currency, sourceCurrency, country });
  const ref = `mock_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
  const forced = fail === true || toMinor(q.amountBaseMYR, 'MYR') % 100 === 13;
  return {
    ref,
    status: forced ? 'failed' : 'paid',
    ...q,
    ...(userId != null && { userId: String(userId) }),
    ...(description && { description }),
  };
};

module.exports = { CURRENCIES, normalizeCurrency, pickRoute, quote, charge };

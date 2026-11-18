const AppError = require('../utils/AppError');
const { loadAccount } = require('./guards');

// Minimum age for mature content by country (ISO alpha-2). PLACEHOLDERS: confirm per region with legal.
const MIN_AGE = { default: 18, KR: 19 };

const ageOf = (birthDate, now = new Date()) => {
  const b = new Date(birthDate);
  if (Number.isNaN(b.getTime())) return null;
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age -= 1;
  return age;
};

// Pure check, also usable to filter list queries: matureAllowed(req.account, req.country)
const matureAllowed = (account, country, { blockedCountries = [] } = {}) => {
  if (!account?.birthDate) return false;
  if (country && blockedCountries.includes(country)) return false;
  const age = ageOf(account.birthDate);
  return age !== null && age >= (MIN_AGE[country] || MIN_AGE.default);
};

// Route guard for endpoints that only serve mature content.
const requireMatureAccess = (opts = {}) => async (req, res, next) => {
  try {
    if (!req.user) throw AppError.unauthorized();
    const account = await loadAccount(req.user.id);
    if (!account?.birthDate) throw new AppError(403, 'AGE_REQUIRED', 'Add your birth date to view this content');
    if (opts.blockedCountries?.includes(req.country)) throw new AppError(451, 'REGION_RESTRICTED', 'Not available in your region');
    if (!matureAllowed(account, req.country, opts)) throw new AppError(403, 'AGE_RESTRICTED', 'You are not old enough to view this content');
    req.account = account;
    next();
  } catch (e) { next(e); }
};

module.exports = { MIN_AGE, ageOf, matureAllowed, requireMatureAccess };

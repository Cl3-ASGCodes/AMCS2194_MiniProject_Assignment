const env = require('../config/env');
const AppError = require('../utils/AppError');

const MIN_AGE_BY_COUNTRY = {
  // Placeholder; confirm per jurisdiction before launch.
};

const minAgeForCountry = (country) => {
  const code = String(country || '').trim().toUpperCase();
  return MIN_AGE_BY_COUNTRY[code] || Number(env.AGE_GATE_DEFAULT_MIN_AGE || 13);
};

const ageOnDate = (birthDate, on = new Date()) => {
  const birth = new Date(birthDate);
  if (Number.isNaN(birth.getTime())) return NaN;
  let age = on.getUTCFullYear() - birth.getUTCFullYear();
  const m = on.getUTCMonth() - birth.getUTCMonth();
  if (m < 0 || (m === 0 && on.getUTCDate() < birth.getUTCDate())) age -= 1;
  return age;
};

const assertOldEnough = ({ birthDate, country }, { required = false } = {}) => {
  if (!birthDate) {
    if (required) throw new AppError(422, 'AGE_GATE_REQUIRED', 'Birth date is required');
    return null;
  }
  const age = ageOnDate(birthDate);
  if (!Number.isFinite(age) || age < 0) throw new AppError(422, 'INVALID_BIRTH_DATE', 'Invalid birth date');
  const minAge = minAgeForCountry(country);
  if (age < minAge) throw new AppError(403, 'AGE_GATE_BLOCKED', `Minimum age is ${minAge}`);
  return { age, minAge };
};

module.exports = { minAgeForCountry, ageOnDate, assertOldEnough, MIN_AGE_BY_COUNTRY };

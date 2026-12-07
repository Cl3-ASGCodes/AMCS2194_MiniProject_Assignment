const env = require('./env');
// PLACEHOLDER VALUES. Confirm the real periods with legal advice for each region before launch.
// Days a soft-deleted account is kept before modules erase its data (by user country, ISO-3166 alpha-2).
module.exports = {
  defaultDays: env.RETENTION_DEFAULT_DAYS || 30,
  byCountry: { /* MY: 30, DE: 30, ... */ },
  notificationsDays: 180,
  auditLogDays: 365,
  revokedTokenDays: 7,
};

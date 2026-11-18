const AppError = require('../utils/AppError');
const cache = require('../services/cache');

const BLOCKED = ['suspended', 'banned', 'deleted'];

// Small cached view of the account used by guards. Email verification lives in users.account_status
// ('pending' = email not verified yet), so there is no separate verified/banned column.
const loadAccount = async (userId) => {
  const { User } = require('../db/models');
  return cache.wrap(`acct:${userId}`, 60, async () => {
    const u = await User.findByPk(userId, { attributes: ['id', 'accountStatus', 'birthDate', 'country', 'role'] });
    return u ? u.toJSON() : null;
  });
};
// Call after verify-email, ban, unban, delete or a birth-date change so guards see it immediately.
const invalidateAccount = (userId) => cache.del(`acct:${userId}`);

const guard = (check) => async (req, res, next) => {
  try {
    if (!req.user) throw AppError.unauthorized();
    const account = await loadAccount(req.user.id);
    if (!account) throw AppError.unauthorized('Account not found');
    check(account);
    req.account = account;
    next();
  } catch (e) { next(e); }
};

const requireVerifiedEmail = guard((a) => {
  if (a.accountStatus === 'pending') throw new AppError(403, 'EMAIL_NOT_VERIFIED', 'Verify your email first');
  if (BLOCKED.includes(a.accountStatus)) throw new AppError(403, 'ACCOUNT_BLOCKED', 'This account is not available');
});
const requireNotBanned = guard((a) => {
  if (BLOCKED.includes(a.accountStatus)) throw new AppError(403, 'ACCOUNT_BLOCKED', 'This account is not available');
});

module.exports = { loadAccount, invalidateAccount, requireVerifiedEmail, requireNotBanned };

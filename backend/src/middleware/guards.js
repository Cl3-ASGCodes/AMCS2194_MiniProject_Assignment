const AppError = require('../utils/AppError');
const { loadActor, invalidateActor } = require('../modules/roles/roles.service');

const BLOCKED = ['suspended', 'banned', 'deleted'];

const loadAccount = loadActor;
const invalidateAccount = invalidateActor;

const guard = (check) => async (req, res, next) => {
  try {
    if (!req.user) throw AppError.unauthorized();
    const account = await loadActor(req.user.id);
    if (!account) throw AppError.unauthorized('Account not found');
    check(account);
    req.account = account;
    req.actor = account;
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

const { User } = require('../db/models');
const AppError = require('../utils/AppError');
const { invalidateAccount } = require('../middleware/guards');
const tokens = require('../utils/tokens');
const audit = require('./audit');
const { assertNotLastAdmin } = require('../modules/roles/roles.service');

const setStatus = async (targetId, actorId, accountStatus, req, meta = {}, options = {}) => {
  if (String(targetId) === String(actorId)) throw AppError.badRequest('An admin cannot change their own status');
  const user = await User.findByPk(targetId, options);
  if (!user) throw AppError.notFound('User not found');
  if (accountStatus !== 'active') await assertNotLastAdmin(targetId);
  await user.update({ accountStatus }, options);
  await invalidateAccount(targetId);
  await tokens.revokeAllForUser(targetId);
  audit.record(req, meta.action || 'admin.user.status', 'user', targetId, { accountStatus, ...(meta.details || {}) });
  return { id: user.id, accountStatus: user.accountStatus };
};

module.exports = { setStatus };

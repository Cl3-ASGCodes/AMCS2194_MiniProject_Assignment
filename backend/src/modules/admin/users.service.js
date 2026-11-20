const { User } = require('../../db/models');
const AppError = require('../../utils/AppError');
const { invalidateAccount } = require('../../middleware/guards');
const tokens = require('../../utils/tokens');
const audit = require('../../services/audit');

const setStatus = async (targetId, actorId, accountStatus, req) => {
  if (String(targetId) === String(actorId)) throw AppError.badRequest('An admin cannot change their own status');
  const user = await User.findByPk(targetId);
  if (!user) throw AppError.notFound('User not found');
  await user.update({ accountStatus });
  await invalidateAccount(targetId);
  await tokens.revokeAllForUser(targetId);
  audit.record(req, 'admin.user.status', 'user', targetId, { accountStatus });
  return { id: user.id, accountStatus: user.accountStatus };
};

module.exports = { setStatus };

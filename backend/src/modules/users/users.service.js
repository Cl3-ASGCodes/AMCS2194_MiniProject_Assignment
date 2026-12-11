const { ForumCategory, User, sequelize } = require('../../db/models');
const storage = require('../../services/storage');
const events = require('../../services/events');
const audit = require('../../services/audit');
const tokens = require('../../utils/tokens');
const password = require('../../utils/password');
const sanitize = require('../../utils/sanitize');
const AppError = require('../../utils/AppError');
const logger = require('../../utils/logger');
const { invalidateAccount } = require('../../middleware/guards');
const uploads = require('../uploads/uploads.service');
const ageGate = require('../../services/ageGate');

const VISIBLE = ['active', 'pending'];

exports.getMe = async (userId) => {
  const u = await User.findByPk(userId);
  if (!u) throw AppError.notFound('User not found');
  return u;
};

exports.getPublic = async (username) => {
  const { normalizeUserTag } = require('./userTag');
  const tag = normalizeUserTag(String(username || ''));
  const u = await User.findOne({
    where: sequelize.where(sequelize.fn('lower', sequelize.col('username')), tag.toLowerCase()),
  });
  if (!u || !VISIBLE.includes(u.accountStatus)) throw AppError.notFound('User not found');
  return u;
};

exports.becomeCreator = async (req, userId) => {
  const u = await exports.getMe(userId);
  const roles = require('../roles/roles.service');
  const actor = await roles.loadActor(userId);
  const already = actor?.roles?.includes('creator') || actor?.roles?.includes('admin');
  if (!already) {
    await roles.grantRole({ userId, roleName: 'creator', assignedBy: userId });
    await audit.record(req, 'creator.self_enrol', 'user', userId);
  }
  return u;
};

exports.getAgeAccess = async (userId) => {
  const u = await exports.getMe(userId);
  const minimumAge = ageGate.minAgeForCountry(u.country);
  const age = u.birthDate ? ageGate.ageOnDate(u.birthDate) : null;
  return {
    birthDateRequired: age === null,
    age,
    minimumAge,
    eligible: age !== null && Number.isFinite(age) && age >= minimumAge,
  };
};

exports.updateProfile = async (userId, input) => {
  const u = await exports.getMe(userId);
  const patch = {};
  if ('displayName' in input) patch.displayName = input.displayName === null ? null : sanitize.plain(input.displayName, 100);
  if ('bio' in input) patch.bio = input.bio === null ? null : sanitize.plain(input.bio, 1000);
  if ('profileSkin' in input) patch.profileSkin = input.profileSkin === null ? null : sanitize.plain(input.profileSkin, 100);
  if ('landingPageConfig' in input) patch.landingPageConfig = input.landingPageConfig;
  return u.update(patch);
};

exports.updateSettings = async (userId, input) => {
  const u = await exports.getMe(userId);
  if ('birthDate' in input || 'country' in input) {
    ageGate.assertOldEnough({ birthDate: 'birthDate' in input ? input.birthDate : u.birthDate, country: 'country' in input ? input.country : u.country });
  }
  await u.update(input);
  await invalidateAccount(userId); // guards cache birth date and country
  return u;
};

// key comes from POST /uploads/presign (kind 'avatar'); assertOwnedKey proves it is the caller's own uploaded file.
exports.setAvatar = async (user, key) => {
  await uploads.assertOwnedKey(user, key, 'avatar');
  const u = await exports.getMe(user.id);
  const old = u.avatarUrl;
  await u.update({ avatarUrl: key });
  if (old && old !== key) storage.remove(old).catch((e) => logger.warn('old avatar cleanup failed', { err: e.message }));
  return u;
};

// Marks the account deleted and starts the retention window. Data is erased later by the retention job (finalizePurge).
exports.deleteAccount = async (req, userId, plainPassword) => {
  const u = await User.unscoped().findByPk(userId);
  if (!u || !(await password.verify(plainPassword, u.passwordHash))) throw AppError.forbidden('Incorrect password');
  const forum = require('../forum/forum.service');
  const owned = await ForumCategory.findAll({ where: { ownerId: userId }, attributes: ['id'] });
  for (const category of owned) await forum.applyOwnerExit(category.id, userId, userId, true, req);
  await u.update({ accountStatus: 'deleted', deletedAt: new Date() });
  await tokens.revokeAllForUser(userId);
  await invalidateAccount(userId);
  await audit.record(req, 'user.delete', 'user', userId);
  events.emit(events.EVENTS.USER_DELETED, { userId });
};

// Runs when the retention window has passed (listener on user.purge).
// Try a real delete (cascades to the user's content). Purchases, tips, commissions and subscriptions use
// ON DELETE RESTRICT so financial records survive: then the account is anonymised instead.
exports.finalizePurge = async (userId) => {
  const u = await User.unscoped().findByPk(userId);
  if (!u) return;
  if (u.avatarUrl) await storage.remove(u.avatarUrl).catch(() => {});
  const reports = require('../reports/reports.service');
  const hasLegalHold = await reports.hasLegalHoldReports(userId);
  if (!hasLegalHold) {
    try {
      await sequelize.transaction((transaction) => u.destroy({ transaction }));
      return;
    } catch (e) {
      if (e.name !== 'SequelizeForeignKeyConstraintError') throw e;
    }
  }
  await u.update({
    username: `deleted_${u.id}`, email: `deleted+${u.id}@acg.invalid`, passwordHash: 'x', displayName: null, bio: null,
    profileSkin: null, landingPageConfig: null, avatarUrl: null, birthDate: null, country: null,
  });
};

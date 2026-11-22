const crypto = require('crypto');
const { User, Role, UserRole, sequelize } = require('../../src/db/models');
const { invalidateActor } = require('../../src/modules/roles/roles.service');

const describeDb = process.env.ACG_TEST_DB === 'dev' ? describe : describe.skip;

const makeUser = async (role = 'user', overrides = {}) => {
  const stamp = crypto.randomBytes(6).toString('hex');
  const grantName = ['creator', 'moderator', 'admin'].includes(role) ? role : 'user';
  const user = await User.create({
    username: `t_${role}_${stamp}`.slice(0, 50),
    email: `t_${role}_${stamp}@example.test`,
    passwordHash: 'test-no-login',
    role: grantName === 'admin' ? 'admin' : 'user',
    accountStatus: 'active',
    ...overrides,
  });
  if (grantName !== 'user') {
    const roleRow = await Role.findOne({ where: { roleName: grantName } });
    await UserRole.create({ userId: user.id, roleId: roleRow.id, assignedAt: new Date() });
    await invalidateActor(user.id);
  }
  return user;
};

const cleanupUsers = async (users) => {
  const ids = users.filter(Boolean).map((u) => u.id);
  if (!ids.length) return;
  const models = [
    'Purchase', 'Tip', 'UserSubscription', 'FeedSuggestion', 'FeedPost',
    'ForumThread', 'AdPost', 'SubscriptionTier', 'MarketplaceItem',
  ];
  for (const name of models) {
    const Model = require('../../src/db/models')[name];
    if (Model) await Model.destroy({ where: { userId: ids }, force: true }).catch(() => {});
  }
  for (const name of ['Purchase', 'Tip', 'UserSubscription', 'FeedPost', 'ForumThread']) {
    const Model = require('../../src/db/models')[name];
    const field = { Purchase: 'userId', Tip: 'fromUserId', UserSubscription: 'userId', FeedPost: 'authorId', ForumThread: 'creatorId' }[name];
    if (Model) await Model.destroy({ where: { [field]: ids }, force: true }).catch(() => {});
  }
  for (const [name, fields] of [
    ['Comment', ['userId']], ['Like', ['userId']], ['Follow', ['followerId', 'followingId']],
    ['Share', ['userId']], ['ForumReply', ['userId']],
  ]) {
    const Model = require('../../src/db/models')[name];
    for (const field of fields) {
      if (Model) await Model.destroy({ where: { [field]: ids }, force: true }).catch(() => {});
    }
  }
  const Tip = require('../../src/db/models').Tip;
  if (Tip) await Tip.destroy({ where: { toCreatorId: ids }, force: true }).catch(() => {});
  for (const name of ['SubscriptionTier', 'MarketplaceItem', 'ForumCategory']) {
    const Model = require('../../src/db/models')[name];
    const field = { SubscriptionTier: 'creatorId', MarketplaceItem: 'creatorId', ForumCategory: 'ownerId' }[name];
    if (Model) await Model.destroy({ where: { [field]: ids }, force: true }).catch(() => {});
  }
  for (const name of ['AdPost', 'Notification', 'UserRole', 'AuditLog']) {
    const Model = require('../../src/db/models')[name];
    const field = { AdPost: 'adminId', Notification: 'userId', UserRole: 'userId', AuditLog: 'actorId' }[name];
    if (Model) await Model.destroy({ where: { [field]: ids }, force: true }).catch(() => {});
  }
  const LegalCase = require('../../src/db/models').ModerationLegalCase;
  if (LegalCase) await LegalCase.destroy({ where: { createdBy: ids }, force: true }).catch(() => {});
  const Report = require('../../src/db/models').Report;
  if (Report) {
    await Report.destroy({ where: { reporterId: ids }, force: true }).catch(() => {});
    await Report.destroy({ where: { reportedUserId: ids }, force: true }).catch(() => {});
  }
  await User.destroy({ where: { id: ids }, force: true }).catch(() => {});
};

module.exports = { describeDb, makeUser, cleanupUsers, sequelize };

const crypto = require('crypto');
const { User, sequelize } = require('../../src/db/models');

const describeDb = process.env.ACG_TEST_DB === 'dev' ? describe : describe.skip;

const makeUser = async (role = 'user', overrides = {}) => {
  const stamp = crypto.randomBytes(6).toString('hex');
  return User.create({
    username: `t_${role}_${stamp}`.slice(0, 50),
    email: `t_${role}_${stamp}@example.test`,
    passwordHash: 'test-no-login',
    role,
    accountStatus: 'active',
    ...overrides,
  });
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
  for (const name of ['SubscriptionTier', 'MarketplaceItem']) {
    const Model = require('../../src/db/models')[name];
    if (Model) await Model.destroy({ where: { creatorId: ids }, force: true }).catch(() => {});
  }
  for (const name of ['AdPost']) {
    const Model = require('../../src/db/models')[name];
    if (Model) await Model.destroy({ where: { adminId: ids }, force: true }).catch(() => {});
  }
  await User.destroy({ where: { id: ids }, force: true }).catch(() => {});
};

module.exports = { describeDb, makeUser, cleanupUsers, sequelize };

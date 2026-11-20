const { SubscriptionTier, UserSubscription } = require('../../db/models');
const { paginate } = require('../../db/helpers');
const AppError = require('../../utils/AppError');
const sanitize = require('../../utils/sanitize');
const { assertOwnerOrRole } = require('../../utils/ownership');
const audit = require('../../services/audit');

const create = (creatorId, input) => SubscriptionTier.create({
  creatorId,
  tierName: sanitize.plain(input.tierName, 100),
  price: input.price,
  benefits: input.benefits ? sanitize.plain(input.benefits, 5000) : null,
  billingCycle: input.billingCycle,
  currency: input.currency,
});

const list = (query, page) => {
  const creatorId = query.creator_id || query.creatorId;
  return paginate(SubscriptionTier, { where: creatorId ? { creatorId } : {} }, page);
};

const find = async (id) => {
  const tier = await SubscriptionTier.findByPk(id);
  if (!tier) throw AppError.notFound('Tier not found');
  return tier;
};

const hasAccess = async (userId, tierId) => {
  const tier = await find(tierId);
  if (String(tier.creatorId) === String(userId)) return true;
  const now = new Date();
  const sub = await UserSubscription.findOne({
    where: { userId, tierId },
    order: [['startDate', 'DESC']],
  });
  if (!sub) return false;
  if (sub.status === 'active') return true;
  return sub.status === 'cancelled' && !!sub.endDate && new Date(sub.endDate) > now;
};

const update = async (id, user, input) => {
  const tier = await find(id);
  assertOwnerOrRole(tier, user, { ownerField: 'creatorId' });
  const patch = {};
  if ('tierName' in input) patch.tierName = sanitize.plain(input.tierName, 100);
  if ('price' in input) patch.price = input.price;
  if ('benefits' in input) patch.benefits = input.benefits === null ? null : sanitize.plain(input.benefits, 5000);
  if ('billingCycle' in input) patch.billingCycle = input.billingCycle;
  if ('currency' in input) patch.currency = input.currency;
  return tier.update(patch);
};

const remove = async (id, user, req) => {
  const tier = await find(id);
  assertOwnerOrRole(tier, user, { ownerField: 'creatorId' });
  const active = await UserSubscription.count({ where: { tierId: id, status: 'active' } });
  if (active) throw AppError.conflict('Tier has active subscribers');
  try {
    await tier.destroy();
  } catch (e) {
    if (e.name === 'SequelizeForeignKeyConstraintError') throw AppError.conflict('Tier has subscription history');
    throw e;
  }
  audit.record(req, 'tier.delete', 'tier', id, { tierName: tier.tierName });
  return { deleted: true };
};

module.exports = { create, list, find, hasAccess, update, remove };

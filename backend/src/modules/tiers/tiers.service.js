const { Op } = require('sequelize');
const { SubscriptionTier, UserSubscription } = require('../../db/models');
const { paginate } = require('../../db/helpers');
const AppError = require('../../utils/AppError');
const sanitize = require('../../utils/sanitize');
const cache = require('../../services/cache');
const access = require('../access/access.service');
const users = require('../users/users.serializer');
const { assertOwnerOrRole } = require('../../utils/ownership');
const audit = require('../../services/audit');
const { resolveUserId } = require('../users/userTag');

const escapeLike = (value) => String(value).replace(/[\\%_]/g, '\\$&');

const create = (creatorId, input) => SubscriptionTier.create({
  creatorId,
  tierName: sanitize.plain(input.tierName, 100),
  price: input.price,
  benefits: input.benefits ? sanitize.plain(input.benefits, 5000) : null,
  billingCycle: input.billingCycle,
  currency: input.currency,
});

const list = async (query, page, currentUserId = null) => {
  const creatorParam = query.creator ?? query.creator_id ?? query.creatorId;
  const creatorId = creatorParam !== undefined ? await resolveUserId(creatorParam, currentUserId) : undefined;
  const where = creatorId ? { creatorId } : {};
  if (query.q) {
    const pattern = `%${escapeLike(query.q)}%`;
    where[Op.or] = [{ tierName: { [Op.like]: pattern } }, { benefits: { [Op.like]: pattern } }];
  }
  const result = await paginate(SubscriptionTier, { where }, page);
  return { rows: await users.attachCreators(result.rows), meta: result.meta };
};

const find = async (id) => {
  const tier = await SubscriptionTier.findByPk(id);
  if (!tier) throw AppError.notFound('Tier not found');
  return tier;
};

const hasAccess = (userId, tierId) => access.hasTierAccess(userId, tierId);

const update = async (id, user, input) => {
  const tier = await find(id);
  assertOwnerOrRole(tier, user, { ownerField: 'creatorId' });
  const patch = {};
  if ('tierName' in input) patch.tierName = sanitize.plain(input.tierName, 100);
  if ('price' in input) patch.price = input.price;
  if ('benefits' in input) patch.benefits = input.benefits === null ? null : sanitize.plain(input.benefits, 5000);
  if ('billingCycle' in input) patch.billingCycle = input.billingCycle;
  if ('currency' in input) patch.currency = input.currency;
  const updated = await tier.update(patch);
  await cache.invalidateContentCache();
  return updated;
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
  await cache.invalidateContentCache();
  return { deleted: true };
};

module.exports = { create, list, find, hasAccess, update, remove };

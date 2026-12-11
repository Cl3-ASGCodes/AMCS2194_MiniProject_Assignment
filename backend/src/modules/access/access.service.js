const { User, SubscriptionTier, UserSubscription, Follow } = require('../../db/models');
const AppError = require('../../utils/AppError');

const sameId = (a, b) => a != null && b != null && String(a) === String(b);

const isAdmin = (actor) => !!actor && (actor.isAdmin || actor.roles?.includes('admin') || actor.role === 'admin');

const price = (value) => Number(value || 0);

const subscriptionGrantsAccess = (subscription, now = new Date()) => {
  if (!subscription) return false;
  if (subscription.status === 'active') return true;
  return subscription.status === 'cancelled' && !!subscription.endDate && new Date(subscription.endDate) > now;
};

const resolveTierAccess = async (userId, tiers, actor = null, creatorId = null) => {
  const list = Array.isArray(tiers) ? tiers : [tiers];
  const result = new Map(list.filter(Boolean).map((tier) => [String(tier.id), false]));
  if (!list.length) return { access: result, maxTierPrice: 0 };
  if (isAdmin(actor) || (creatorId && sameId(userId, creatorId))) {
    for (const tier of list) result.set(String(tier.id), true);
    return { access: result, maxTierPrice: Math.max(...list.map((tier) => price(tier.price))) };
  }
  if (!userId) return { access: result, maxTierPrice: 0 };

  const subscriptions = await UserSubscription.findAll({
    where: { userId, tierId: list.map((tier) => tier.id) },
  });
  const direct = new Map(list.map((tier) => [String(tier.id), false]));
  for (const subscription of subscriptions) {
    if (subscriptionGrantsAccess(subscription)) direct.set(String(subscription.tierId), true);
  }
  const creators = [...new Set(list.map((tier) => String(tier.creatorId)))];
  const creatorMax = new Map(creators.map((id) => [id, 0]));
  for (const tier of list) {
    if (direct.get(String(tier.id)) && price(tier.price) > 0) {
      const key = String(tier.creatorId);
      creatorMax.set(key, Math.max(creatorMax.get(key) || 0, price(tier.price)));
    }
  }
  for (const tier of list) {
    const unlocked = direct.get(String(tier.id)) || (price(tier.price) > 0 && creatorMax.get(String(tier.creatorId)) >= price(tier.price));
    result.set(String(tier.id), unlocked);
  }
  return {
    access: result,
    maxTierPrice: Math.max(0, ...list.filter((tier) => result.get(String(tier.id))).map((tier) => price(tier.price))),
  };
};

const hasTierAccess = async (userId, tierId, actor = null) => {
  const tier = await SubscriptionTier.findByPk(tierId);
  if (!tier) return false;
  return (await resolveTierAccess(userId, [tier], actor, tier.creatorId)).access.get(String(tier.id));
};

const canAccessGate = async (userId, tier, actor = null, authorId = null) => {
  if (!tier) return true;
  if (isAdmin(actor) || (authorId && sameId(userId, authorId))) return true;
  return (await resolveTierAccess(userId, [tier], actor, tier.creatorId)).access.get(String(tier.id));
};

const accessMetadata = (tier) => ({
  requiredTierId: tier.id,
  requiredTierName: tier.tierName,
  requiredTierPrice: price(tier.price),
  reason: 'SUBSCRIPTION_REQUIRED',
});

const creatorAccess = async (creatorId, userId, actor = null) => {
  const creator = await User.findByPk(creatorId, { attributes: ['id', 'username'] });
  if (!creator) throw AppError.notFound('Creator not found');
  const tiers = await SubscriptionTier.findAll({ where: { creatorId }, order: [['price', 'ASC'], ['id', 'ASC']] });
  const resolved = await resolveTierAccess(userId, tiers, actor, creatorId);
  const [followerCount, following] = await Promise.all([
    Follow.count({ where: { followingId: creatorId } }),
    userId ? Follow.findOne({ where: { followerId: userId, followingId: creatorId } }) : null,
  ]);
  return {
    creatorId: creator.id,
    username: creator.username,
    hasAccess: isAdmin(actor) || sameId(userId, creatorId) || tiers.some((tier) => resolved.access.get(String(tier.id))),
    activeTierIds: tiers.filter((tier) => resolved.access.get(String(tier.id))).map((tier) => tier.id),
    maxTierPrice: resolved.maxTierPrice,
    following: !!following,
    followerCount,
    tiers: tiers.map((tier) => ({
      id: tier.id,
      tierName: tier.tierName,
      price: price(tier.price),
      hasAccess: !!resolved.access.get(String(tier.id)),
    })),
  };
};

module.exports = {
  sameId,
  isAdmin,
  subscriptionGrantsAccess,
  resolveTierAccess,
  hasTierAccess,
  canAccessGate,
  accessMetadata,
  creatorAccess,
};

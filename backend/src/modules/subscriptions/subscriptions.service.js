const { SubscriptionTier, UserSubscription } = require('../../db/models');
const { withTransaction, paginate } = require('../../db/helpers');
const payments = require('../../services/payments');
const cache = require('../../services/cache');
const AppError = require('../../utils/AppError');
const { assertOwnerOrRole } = require('../../utils/ownership');

const addMonths = (date, months) => {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
};

// The duplicate check and the insert share a transaction. MySQL has no unique constraint on
// (user_id, tier_id), so this is an application-level 409 (documented in the handoff report).
const subscribe = (userId, input, opts = {}) => withTransaction(async (transaction) => {
  const tier = await SubscriptionTier.findByPk(input.tierId, { transaction });
  if (!tier) throw AppError.notFound('Tier not found');
  if (String(tier.creatorId) === String(userId)) throw new AppError(422, 'SELF_SUBSCRIPTION', 'You cannot subscribe to your own tier');

  const existing = await UserSubscription.findOne({
    where: { userId, tierId: input.tierId, status: 'active' }, transaction,
  });
  if (existing) throw AppError.conflict('Already actively subscribed to this tier');

  const charge = await payments.charge({
    amount: tier.price,
    sourceCurrency: tier.currency,
    currency: input.currency || tier.currency,
    userId,
    description: `Subscription: ${tier.tierName}`,
    fail: opts.fail,
  });
  if (charge.status !== 'paid') throw new AppError(422, 'PAYMENT_FAILED', 'Payment failed');

  const startDate = new Date();
  const endDate = addMonths(startDate, tier.billingCycle === 'yearly' ? 12 : 1);
  const subscription = await UserSubscription.create({
    userId, tierId: input.tierId, status: 'active', startDate, endDate,
    stripeSubscriptionId: charge.ref,
  }, { transaction });
  await cache.invalidateContentCache();
  return { subscription, charge };
});

const list = (userId, page, query = {}) => paginate(UserSubscription, {
  where: { userId, ...(query.status && { status: query.status }) },
}, page);

const cancel = async (id, user) => {
  const sub = await UserSubscription.findByPk(id);
  assertOwnerOrRole(sub, user, { ownerField: 'userId' });
  if (sub.status !== 'cancelled') await sub.update({ status: 'cancelled' });
  await cache.invalidateContentCache();
  return sub;
};

module.exports = { subscribe, list, cancel };

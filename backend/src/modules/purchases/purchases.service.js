const { MarketplaceItem, Purchase } = require('../../db/models');
const { withTransaction, paginate } = require('../../db/helpers');
const payments = require('../../services/payments');
const AppError = require('../../utils/AppError');

// Marketplace prices are stored as MYR base amounts (the schema has no item currency column).
// Purchase.amount and Purchase.currency therefore record the MYR base amount and 'MYR'.
const buy = (userId, input, opts = {}) => withTransaction(async (transaction) => {
  const item = await MarketplaceItem.findByPk(input.itemId, { transaction });
  if (!item) throw AppError.notFound('Item not found');

  const charge = await payments.charge({
    amount: item.price,
    sourceCurrency: 'MYR',
    currency: input.currency,
    country: input.country,
    userId,
    description: `Item: ${item.itemName}`,
    fail: opts.fail,
  });
  const purchase = await Purchase.create({
    userId,
    itemId: input.itemId,
    amount: charge.amountBaseMYR,
    currency: 'MYR',
    platformFee: charge.platformFeeMYR,
    paymentStatus: charge.status,
    externalGatewayRef: charge.ref,
    purchasedAt: new Date(),
  }, { transaction });
  return { purchase, charge };
});

const quote = (input) => payments.quote({
  amount: input.amount,
  sourceCurrency: input.sourceCurrency || 'MYR',
  currency: input.currency || 'MYR',
  country: input.country,
});

const list = (userId, page) => paginate(Purchase, { where: { userId } }, page);

const ownsPaidItem = async (userId, itemId) => {
  const row = await Purchase.findOne({ where: { userId, itemId, paymentStatus: 'paid' } });
  return !!row;
};

module.exports = { buy, quote, list, ownsPaidItem };

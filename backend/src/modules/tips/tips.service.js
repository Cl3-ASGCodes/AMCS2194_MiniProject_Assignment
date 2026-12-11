const { User, Tip } = require('../../db/models');
const { withTransaction } = require('../../db/helpers');
const payments = require('../../services/payments');
const AppError = require('../../utils/AppError');
const sanitize = require('../../utils/sanitize');
const roles = require('../roles/roles.service');

const send = (fromUserId, input, opts = {}) => withTransaction(async (transaction) => {
  const { resolveUserId } = require('../users/userTag');
  const creatorId = await resolveUserId(input.creatorTag ?? input.userTag ?? input.creatorId, fromUserId);
  if (String(creatorId) === String(fromUserId)) throw new AppError(422, 'SELF_TIP', 'You cannot tip yourself');
  const creator = await User.findByPk(creatorId, { transaction });
  const creatorActor = creator ? await roles.loadActor(creator.id) : null;
  if (!creator || !creatorActor || !['creator', 'admin'].some((r) => creatorActor.roles.includes(r))) throw AppError.notFound('Creator not found');

  const charge = await payments.charge({
    amount: input.amount,
    currency: input.currency,
    country: input.country,
    userId: fromUserId,
    description: `Tip for ${creator.displayName || creator.username}`,
    fail: opts.fail,
  });
  const tip = await Tip.create({
    fromUserId,
    toCreatorId: creator.id,
    amount: charge.amountBaseMYR,
    currency: 'MYR',
    platformFee: charge.platformFeeMYR,
    message: input.message ? sanitize.plain(input.message, 255) : null,
    paymentStatus: charge.status,
    externalGatewayRef: charge.ref,
  }, { transaction });
  return { tip, charge };
});

module.exports = { send };

const { MarketplaceItem, User } = require('../../db/models');
const { paginate } = require('../../db/helpers');
const { ownsPaidItem } = require('../purchases/purchases.service');
const AppError = require('../../utils/AppError');

const list = (page) => paginate(MarketplaceItem, { where: { itemType: 'skin' } }, page);

const apply = async (userId, itemId) => {
  const item = await MarketplaceItem.findByPk(itemId);
  if (!item || item.itemType !== 'skin') throw AppError.notFound('Skin not found');
  if (!await ownsPaidItem(userId, itemId)) throw AppError.forbidden('Skin not owned');
  const user = await User.findByPk(userId);
  await user.update({ profileSkin: String(itemId) });
  return { profileSkin: String(itemId) };
};

const reset = async (userId) => {
  const user = await User.findByPk(userId);
  await user.update({ profileSkin: null });
  return { profileSkin: null };
};

module.exports = { list, apply, reset };

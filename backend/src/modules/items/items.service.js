const { Op } = require('sequelize');
const { MarketplaceItem, Purchase } = require('../../db/models');
const { paginate } = require('../../db/helpers');
const AppError = require('../../utils/AppError');
const sanitize = require('../../utils/sanitize');
const users = require('../users/users.serializer');
const { assertOwnerOrRole } = require('../../utils/ownership');
const { resolveUserId } = require('../users/userTag');

const escapeLike = (value) => String(value).replace(/[\\%_]/g, '\\$&');

const create = (creatorId, input) => MarketplaceItem.create({
  creatorId,
  itemName: sanitize.plain(input.itemName, 255),
  description: input.description ? sanitize.plain(input.description, 5000) : null,
  price: input.price,
  itemType: input.itemType,
  mediaUrl: input.mediaUrl || null,
});

const list = async (query, page, currentUserId = null) => {
  const creatorParam = query.creator ?? query.creator_id ?? query.creatorId;
  const resolvedCreatorId = creatorParam !== undefined ? await resolveUserId(creatorParam, currentUserId) : undefined;
  const where = {
    ...(resolvedCreatorId && { creatorId: resolvedCreatorId }),
    ...(query.item_type && { itemType: query.item_type }),
  };
  if (query.q) {
    const pattern = `%${escapeLike(query.q)}%`;
    where[Op.or] = [{ itemName: { [Op.like]: pattern } }, { description: { [Op.like]: pattern } }];
  }
  const result = await paginate(MarketplaceItem, { where }, page);
  return { rows: await users.attachCreators(result.rows), meta: result.meta };
};

const find = async (id) => {
  const item = await MarketplaceItem.findByPk(id);
  if (!item) throw AppError.notFound('Item not found');
  return item;
};

const get = async (id) => {
  const [item] = await users.attachCreators([await find(id)]);
  return item;
};

const update = async (id, user, input) => {
  const item = await find(id);
  assertOwnerOrRole(item, user, { ownerField: 'creatorId' });
  const patch = {};
  if ('itemName' in input) patch.itemName = sanitize.plain(input.itemName, 255);
  if ('description' in input) patch.description = input.description === null ? null : sanitize.plain(input.description, 5000);
  if ('price' in input) patch.price = input.price;
  if ('itemType' in input) patch.itemType = input.itemType;
  if ('mediaUrl' in input) {
    // Same signed-URL resubmission guard as artworks/posts: never persist an
    // expiring signed URL that merely wraps the stored key.
    const value = input.mediaUrl;
    const signedResubmit = typeof value === 'string' && /^https?:\/\//.test(value)
      && item.mediaUrl && !/^https?:\/\//.test(item.mediaUrl)
      && value.includes(item.mediaUrl);
    if (!signedResubmit) patch.mediaUrl = value === null ? null : value;
  }
  return item.update(patch);
};

const remove = async (id, user) => {
  const item = await find(id);
  assertOwnerOrRole(item, user, { ownerField: 'creatorId' });
  if (await Purchase.count({ where: { itemId: id } })) throw AppError.conflict('Item has purchases');
  await item.destroy();
  return { deleted: true };
};

module.exports = { create, list, find, get, update, remove };

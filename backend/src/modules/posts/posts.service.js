const { Op, QueryTypes } = require('sequelize');
const { FeedPost, SubscriptionTier, sequelize } = require('../../db/models');
const AppError = require('../../utils/AppError');
const sanitize = require('../../utils/sanitize');
const moderation = require('../../services/moderation');
const cache = require('../../services/cache');
const roles = require('../roles/roles.service');
const serializer = require('./post.serializer');
const { assertOwnerOrRole } = require('../../utils/ownership');
const access = require('../access/access.service');
const uploads = require('../uploads/uploads.service');
const translation = require('../../services/translate');

const escapeLike = (value) => String(value).replace(/[\\%_]/g, '\\$&');

const resolveMediaUrl = async (input, user) => {
  if (input.mediaKey != null) return uploads.assertOwnedKey(user, input.mediaKey, 'post');
  return input.mediaUrl;
};

const exists = async (table, column, id) => {
  if (!id) return;
  const rows = await sequelize.query(`SELECT ${column} AS id FROM ${table} WHERE ${column} = ?`, {
    replacements: [id], type: QueryTypes.SELECT,
  });
  if (!rows.length) throw AppError.badRequest(`${column} does not exist`);
};

const assertTierOwner = async (tierId, authorId, actor) => {
  if (!tierId) return;
  const tier = await SubscriptionTier.findByPk(tierId);
  if (!tier) throw AppError.badRequest('requiredTierId does not exist');
  if (!access.isAdmin(actor) && !access.sameId(tier.creatorId, authorId)) throw AppError.badRequest('requiredTierId must belong to the post author');
};

const create = async (authorId, input, actor = null) => {
  const contentId = input.contentId || input.content_id;
  const artworkId = input.artworkId || input.artwork_id;
  const requiredTierId = input.requiredTierId || null;
  await exists('contents', 'content_id', contentId);
  await exists('artwork_posts', 'artwork_id', artworkId);
  await assertTierOwner(requiredTierId, authorId, actor);
  const text = sanitize.plain(input.postContent, 500);
  await moderation.assertCleanText(text);
  const mediaUrl = (await resolveMediaUrl(input, { id: authorId })) || null;
  const post = await FeedPost.create({
    authorId, postContent: text, mediaUrl,
    contentId: contentId || null, artworkId: artworkId || null, requiredTierId,
  });
  await cache.invalidateContentCache();
  return post;
};

const find = async (id) => {
  const post = await FeedPost.findByPk(id);
  if (!post) throw AppError.notFound('Post not found');
  return post;
};

const visiblePostWhere = (actor) => {
  const where = {};
  if (roles.isAdmin(actor) || roles.hasRole(actor, 'moderator') || roles.hasRole(actor, 'post_moderator')) return where;
  const scoped = (actor?.grants || [])
    .filter((g) => ['forum_moderator', 'forum_owner'].includes(g.role) && g.scopeType === 'forum_category')
    .map((g) => g.scopeId);
  where[Op.or] = [
    { moderationStatus: 'visible' },
    ...(scoped.length ? [{ forumCategoryId: { [Op.in]: scoped } }] : []),
  ];
  return where;
};

const findVisible = async (id, actor, userId = null) => {
  const post = await FeedPost.findOne({
    where: { id, ...visiblePostWhere(actor) },
    attributes: serializer.LIST_ATTRIBUTES,
  });
  if (!post) throw AppError.notFound('Post not found');
  const data = await serializer.serializePost(post, { userId, actor });
  if (data.locked) {
    const error = new AppError(403, 'CONTENT_LOCKED', 'This post requires a subscription');
    error.details = data.access;
    throw error;
  }
  return data;
};

const list = async (query, page, actor = null, userId = null) => {
  const { rows, count } = await FeedPost.findAndCountAll({
    where: {
      ...(query.authorId && { authorId: query.authorId }),
      ...(query.q && { postContent: { [Op.like]: `%${escapeLike(query.q)}%` } }),
      ...visiblePostWhere(actor),
    },
    attributes: serializer.LIST_ATTRIBUTES,
    order: page.order,
    limit: page.limit,
    offset: page.offset,
  });
  const data = await serializer.serializePosts(rows, { userId, actor });
  return {
    rows: data,
    meta: { page: page.page, limit: page.limit, total: count, hasMore: page.offset + rows.length < count },
  };
};

const update = async (id, user, input, actor = null) => {
  const post = await find(id);
  assertOwnerOrRole(post, user, { ownerField: 'authorId' });
  const patch = {};
  if ('postContent' in input) {
    patch.postContent = sanitize.plain(input.postContent, 500);
    await moderation.assertCleanText(patch.postContent);
  }
  if ('mediaUrl' in input || 'mediaKey' in input) {
    // Edit forms initialise mediaUrl from the serializer's signed URL.
    // Resubmitting it unchanged would store an expiring link over the key —
    // keep the stored value when the incoming URL merely wraps it.
    const incoming = input.mediaUrl;
    const signedResubmit = input.mediaKey == null
      && typeof incoming === 'string' && /^https?:\/\//.test(incoming)
      && post.mediaUrl && !/^https?:\/\//.test(post.mediaUrl)
      && incoming.includes(post.mediaUrl);
    if (!signedResubmit) patch.mediaUrl = await resolveMediaUrl(input, user);
  }
  if ('requiredTierId' in input) {
    await assertTierOwner(input.requiredTierId, post.authorId, actor);
    patch.requiredTierId = input.requiredTierId || null;
  }
  const updated = await post.update(patch);
  await cache.invalidateContentCache();
  return updated;
};

const remove = async (id, user) => {
  const post = await find(id);
  assertOwnerOrRole(post, user, { ownerField: 'authorId' });
  await post.destroy();
  await cache.invalidateContentCache();
  return { deleted: true };
};

const translatePost = async (id, target, actor = null, userId = null) => {
  const post = await findVisible(id, actor, userId);
  const result = await translation.translate(post.postContent, target);
  return {
    text: sanitize.plain(result.text, 5000),
    target: result.target || target,
    detectedSource: result.detectedSource,
    provider: result.provider,
    cached: result.cached,
  };
};

module.exports = { create, find, findVisible, list, update, remove, translatePost, resolveMediaUrl, visiblePostWhere };

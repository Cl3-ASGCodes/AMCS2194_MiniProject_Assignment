const { Op } = require('sequelize');
const { FeedPost, ForumCategory, ForumThread, User } = require('../../db/models');
const { paginate } = require('../../db/helpers');
const AppError = require('../../utils/AppError');
const sanitize = require('../../utils/sanitize');
const moderation = require('../../services/moderation');
const audit = require('../../services/audit');
const cache = require('../../services/cache');
const { notify } = require('../../services/notify');
const roles = require('../roles/roles.service');
const { isOwner } = require('../../utils/ownership');

const FORUM_SCOPE = 'forum_category';

const invalidateForumCache = async () => {
  try {
    const keys = await cache.redis.keys('http:*:*forum/categories*');
    if (keys.length) await cache.del(...keys);
  } catch (_) { /* cache is best-effort */ }
};

const assertForumManager = (actor, categoryId, thread = null) => {
  if (!actor) throw AppError.unauthorized();
  if (roles.isAdmin(actor) || roles.hasRole(actor, 'moderator')) return true;
  if (thread && isOwner(thread, actor, 'creatorId')) return true;
  if (roles.hasRole(actor, 'forum_moderator', { scopeType: FORUM_SCOPE, scopeId: categoryId })) return true;
  if (roles.hasRole(actor, 'forum_owner', { scopeType: FORUM_SCOPE, scopeId: categoryId })) return true;
  throw AppError.forbidden();
};

const assertThreadModerator = (actor, categoryId) => {
  if (!actor) throw AppError.unauthorized();
  if (roles.isAdmin(actor) || roles.hasRole(actor, 'moderator') || roles.hasRole(actor, 'post_moderator')) return true;
  return assertForumManager(actor, categoryId);
};

const createCategory = async (userId, input, req) => {
  const category = await ForumCategory.create({
    categoryName: sanitize.plain(input.categoryName, 100),
    description: input.description ? sanitize.plain(input.description, 2000) : null,
    ownerId: userId,
  });
  await roles.grantRole({ userId, roleName: 'forum_owner', scopeType: FORUM_SCOPE, scopeId: category.id, assignedBy: userId });
  await invalidateForumCache();
  if (req) audit.record(req, 'forum.category.create', 'forum_category', category.id, { name: category.categoryName });
  return category;
};

const listCategories = (page) => paginate(ForumCategory, { where: {} }, page);

const findCategory = async (id) => {
  const category = await ForumCategory.findByPk(id);
  if (!category) throw AppError.notFound('Category not found');
  return category;
};

const updateCategory = async (id, actor, input, req) => {
  const category = await findCategory(id);
  assertForumManager(actor, id);
  const patch = {};
  if ('categoryName' in input) patch.categoryName = sanitize.plain(input.categoryName, 100);
  if ('description' in input) patch.description = input.description ? sanitize.plain(input.description, 2000) : null;
  const updated = await category.update(patch);
  await invalidateForumCache();
  audit.record(req, 'forum.category.update', 'forum_category', id, patch);
  return updated;
};

const destroyCategory = async (id, actorId) => {
  await FeedPost.update({ forumThreadId: null, forumCategoryId: null }, { where: { forumCategoryId: id } });
  await ForumThread.destroy({ where: { categoryId: id } });
  await ForumCategory.destroy({ where: { id } });
  await invalidateForumCache();
  audit.log({ actorId, action: 'forum.category.delete', targetType: 'forum_category', targetId: id });
  return { deleted: true };
};

const planOwnerExit = async (categoryId, exOwnerId, confirm = false) => {
  const owners = (await roles.activeGrants('forum_owner', FORUM_SCOPE, categoryId)).filter((g) => String(g.id) !== String(exOwnerId));
  if (owners.length) return { promoted: null, requiresConfirmation: false, deleted: false };
  const moderators = (await roles.activeGrants('forum_moderator', FORUM_SCOPE, categoryId)).filter((g) => String(g.id) !== String(exOwnerId));
  if (moderators.length) return { promoted: moderators[0], requiresConfirmation: false, deleted: false };
  return { promoted: null, requiresConfirmation: !confirm, deleted: !!confirm };
};

const applyOwnerExit = async (categoryId, exOwnerId, actorId, confirm, req) => {
  const category = await findCategory(categoryId);
  if (String(category.ownerId) !== String(exOwnerId)) throw AppError.badRequest('User is not the forum owner');
  const plan = await planOwnerExit(categoryId, exOwnerId, confirm);
  if (plan.requiresConfirmation && !confirm) {
    throw new AppError(409, 'FORUM_WITHOUT_OWNER', 'No moderator remains; confirm forum deletion');
  }
  const removed = await roles.revokeRole({ userId: exOwnerId, roleName: 'forum_owner', scopeType: FORUM_SCOPE, scopeId: categoryId });
  if (plan.promoted) {
    await roles.grantRole({ userId: plan.promoted.id, roleName: 'forum_owner', scopeType: FORUM_SCOPE, scopeId: categoryId, assignedBy: actorId || exOwnerId });
    await ForumCategory.update({ ownerId: plan.promoted.id }, { where: { id: categoryId } });
    await notify(plan.promoted.id, 'forum.owner.promoted', { categoryId, actorId });
  }
  if (plan.deleted) await destroyCategory(categoryId, actorId || exOwnerId);
  audit.record(req, 'forum.owner.exit', 'forum_category', categoryId, { exOwnerId, promotedId: plan.promoted?.id || null, deleted: plan.deleted });
  return { removed, promoted: plan.promoted ? { id: plan.promoted.id, username: plan.promoted.username } : null, deleted: plan.deleted };
};

const leaveCategory = async (categoryId, userId, confirm, req) => applyOwnerExit(categoryId, userId, userId, confirm, req);

const assignModerator = async (categoryId, targetId, actorId, req) => {
  const actor = await roles.loadActor(actorId);
  assertForumManager(actor, categoryId);
  const target = await User.findByPk(targetId);
  if (!target) throw AppError.notFound('User not found');
  if (target.accountStatus !== 'active') throw AppError.badRequest('Moderator must be active');
  const row = await roles.grantRole({ userId: targetId, roleName: 'forum_moderator', scopeType: FORUM_SCOPE, scopeId: categoryId, assignedBy: actorId });
  audit.record(req, 'forum.moderator.grant', 'forum_category', categoryId, { targetId });
  await notify(targetId, 'forum.moderator.granted', { categoryId, actorId });
  return { id: row.id, categoryId: String(categoryId), userId: targetId };
};

const revokeModerator = async (categoryId, targetId, actorId, req) => {
  const actor = await roles.loadActor(actorId);
  assertForumManager(actor, categoryId);
  const removed = await roles.revokeRole({ userId: targetId, roleName: 'forum_moderator', scopeType: FORUM_SCOPE, scopeId: categoryId });
  audit.record(req, 'forum.moderator.revoke', 'forum_category', categoryId, { targetId, removed });
  await notify(targetId, 'forum.moderator.revoked', { categoryId, actorId });
  return { removed };
};

const createThread = async (creatorId, input) => {
  const categoryId = input.categoryId;
  await findCategory(categoryId);
  const title = sanitize.plain(input.title, 255);
  const body = sanitize.rich(input.threadBody, 20000);
  await moderation.assertCleanText(body.replace(/<[^>]*>/g, ' '));
  return ForumThread.create({ categoryId, creatorId, title, threadBody: body });
};

const visibleThreadWhere = (query, actor) => {
  const categoryId = query.category_id || query.categoryId;
  const where = {
    ...(categoryId && { categoryId }),
    ...(query.q && { title: { [Op.like]: `%${query.q}%` } }),
  };
  if (roles.isAdmin(actor) || roles.hasRole(actor, 'moderator') || roles.hasRole(actor, 'post_moderator')) return where;
  const scoped = (actor?.grants || [])
    .filter((g) => ['forum_moderator', 'forum_owner'].includes(g.role) && g.scopeType === FORUM_SCOPE)
    .map((g) => g.scopeId);
  where[Op.or] = [
    { moderationStatus: 'visible' },
    ...(scoped.length ? [{ categoryId: { [Op.in]: scoped } }] : []),
  ];
  return where;
};

const listThreads = (query, page, actor) => paginate(ForumThread, { where: visibleThreadWhere(query, actor) }, page);

const findThreadRaw = async (id) => {
  const thread = await ForumThread.findByPk(id);
  if (!thread) throw AppError.notFound('Thread not found');
  return thread;
};

const findThread = async (id, actor) => {
  const thread = await ForumThread.findOne({ where: { id, ...visibleThreadWhere({}, actor) } });
  if (!thread) throw AppError.notFound('Thread not found');
  return thread;
};

const updateThread = async (id, actor, input) => {
  const thread = await findThreadRaw(id);
  assertForumManager(actor, thread.categoryId, thread);
  const patch = {};
  if ('title' in input) patch.title = sanitize.plain(input.title, 255);
  if ('threadBody' in input) {
    patch.threadBody = sanitize.rich(input.threadBody, 20000);
    await moderation.assertCleanText(patch.threadBody.replace(/<[^>]*>/g, ' '));
  }
  if ('categoryId' in input) {
    await findCategory(input.categoryId);
    assertForumManager(actor, input.categoryId);
    patch.categoryId = input.categoryId;
  }
  return thread.update(patch);
};

const removeThread = async (id, actor, req) => {
  const thread = await findThreadRaw(id);
  assertForumManager(actor, thread.categoryId, thread);
  if (!isOwner(thread, actor, 'creatorId')) audit.record(req, 'forum.thread.delete', 'forum_thread', id);
  await FeedPost.update({ forumThreadId: null, forumCategoryId: null }, { where: { forumThreadId: id } });
  await thread.destroy();
  return { deleted: true };
};

const moderateThread = async (id, actor, input, req) => {
  const thread = await findThreadRaw(id);
  assertThreadModerator(actor, thread.categoryId);
  const patch = { moderatedBy: actor.id, moderatedAt: new Date() };
  if (input.moderationStatus) patch.moderationStatus = input.moderationStatus;
  if ('isPinned' in input) patch.isPinned = input.isPinned;
  if ('isLocked' in input) patch.isLocked = input.isLocked;
  if ('moderationReason' in input) patch.moderationReason = input.moderationReason ? sanitize.plain(input.moderationReason, 500) : null;
  const updated = await thread.update(patch);
  await FeedPost.update({
    moderationStatus: patch.moderationStatus || thread.moderationStatus,
    ...('isPinned' in patch && { isPinned: patch.isPinned }),
    ...('isLocked' in patch && { isLocked: patch.isLocked }),
    moderatedBy: actor.id,
    moderatedAt: patch.moderatedAt,
    moderationReason: patch.moderationReason,
  }, { where: { forumThreadId: id } });
  audit.record(req, 'forum.thread.moderate', 'forum_thread', id, patch);
  await notify(thread.creatorId, 'forum.thread.moderated', { threadId: id, ...patch });
  return updated;
};

module.exports = {
  FORUM_SCOPE,
  assertForumManager,
  assertThreadModerator,
  createCategory,
  listCategories,
  findCategory,
  updateCategory,
  destroyCategory,
  planOwnerExit,
  applyOwnerExit,
  leaveCategory,
  assignModerator,
  revokeModerator,
  createThread,
  listThreads,
  findThread,
  updateThread,
  removeThread,
  moderateThread,
};

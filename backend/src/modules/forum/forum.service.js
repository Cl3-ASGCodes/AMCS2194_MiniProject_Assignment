const { Op, literal } = require('sequelize');
const { FeedPost, ForumCategory, ForumThread, ForumReply, User } = require('../../db/models');
const { paginate } = require('../../db/helpers');
const AppError = require('../../utils/AppError');
const sanitize = require('../../utils/sanitize');
const moderation = require('../../services/moderation');
const audit = require('../../services/audit');
const cache = require('../../services/cache');
const { notify } = require('../../services/notify');
const roles = require('../roles/roles.service');
const engagement = require('../engagement/engagement.service');
const { authorMap } = require('../users/users.serializer');
const { isOwner } = require('../../utils/ownership');

const FORUM_SCOPE = 'forum_category';
// Sequelize aliases the table as `ForumThread`, so correlated subqueries and order
// clauses must use that alias rather than the physical `forum_threads` name.
const ENGAGEMENT_SCORE_SQL = `(
  (SELECT COUNT(*) FROM likes WHERE target_type = 'forum_thread' AND target_id = ForumThread.thread_id)
  + (SELECT COUNT(*) FROM comments WHERE target_type = 'forum_thread' AND target_id = ForumThread.thread_id)
  + (SELECT COUNT(*) FROM forum_replies WHERE thread_id = ForumThread.thread_id)
)`;
const TOP_ORDER = [[literal('ForumThread.is_pinned'), 'DESC'], [literal(ENGAGEMENT_SCORE_SQL), 'DESC'], ['createdAt', 'DESC'], ['id', 'DESC']];
const HOT_ORDER = [[literal('ForumThread.is_pinned'), 'DESC'], [literal(`${ENGAGEMENT_SCORE_SQL} / GREATEST(TIMESTAMPDIFF(HOUR, ForumThread.created_at, NOW()) + 2, 1)`), 'DESC'], ['createdAt', 'DESC'], ['id', 'DESC']];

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

const listCategories = (page, actor = null, mine = false) => {
  let where = {};
  if (mine) {
    const userId = actor?.id || actor?.userId || null;
    const scopedIds = (actor?.grants || [])
      .filter((g) => ['forum_moderator', 'forum_owner'].includes(g.role) && g.scopeType === FORUM_SCOPE)
      .map((g) => g.scopeId);
    where = userId
      ? { [Op.or]: [{ ownerId: userId }, ...(scopedIds.length ? [{ id: { [Op.in]: scopedIds } }] : [])] }
      : { id: -1 };
  }
  return paginate(ForumCategory, { where }, page);
};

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
  const creatorId = query.creatorId || query.authorId;
  const where = {
    ...(categoryId && { categoryId }),
    ...(creatorId && { creatorId }),
    ...(query.q && { title: { [Op.like]: `%${query.q}%` } }),
  };
  if (roles.isAdmin(actor) || roles.hasRole(actor, 'moderator') || roles.hasRole(actor, 'post_moderator')) return where;
  const scoped = (actor?.grants || [])
    .filter((g) => ['forum_moderator', 'forum_owner'].includes(g.role) && g.scopeType === FORUM_SCOPE)
    .map((g) => g.scopeId);
  const viewingOwnThreads = creatorId && actor?.id && String(creatorId) === String(actor.id);
  where[Op.or] = [
    { moderationStatus: 'visible' },
    ...(scoped.length ? [{ categoryId: { [Op.in]: scoped } }] : []),
    ...(viewingOwnThreads ? [{ creatorId: actor.id }] : []),
  ];
  return where;
};

const serializeThreads = async (threads, actor, userId = null) => {
  const authors = await authorMap(threads.map((thread) => ({ authorId: thread.creatorId })));
  const counts = await engagement.countsFor('forum_thread', threads.map((thread) => thread.id), userId);
  const liked = await engagement.likedByMe('forum_thread', threads.map((thread) => thread.id), userId);
  const following = await engagement.followingAuthors(threads.map((thread) => thread.creatorId), userId);
  const replies = threads.length
    ? await ForumReply.count({ where: { threadId: threads.map((thread) => thread.id) }, group: ['threadId'] })
    : [];
  const replyCounts = new Map(replies.map((row) => [String(row.threadId), Number(row.count)]));
  return threads.map((thread) => {
    const entryCounts = counts.get(String(thread.id)) || { likeCount: 0, commentCount: 0, shareCount: 0 };
    return {
      ...thread.toJSON(),
      author: authors.get(String(thread.creatorId)) || null,
      likeCount: entryCounts.likeCount,
      commentCount: entryCounts.commentCount + (replyCounts.get(String(thread.id)) || 0),
      shareCount: entryCounts.shareCount,
      ...(userId && {
        likedByMe: liked.has(String(thread.id)),
        followingAuthor: following.has(String(thread.creatorId)),
      }),
    };
  });
};

const listThreads = async (query, page, actor, userId = null) => {
  const { resolveUserId } = require('../users/userTag');
  const creatorParam = query.creator ?? query.creatorId ?? query.authorId;
  if (creatorParam !== undefined) query = { ...query, creatorId: await resolveUserId(creatorParam, userId ?? actor?.id) };
  const sort = query.sort || page.sort || 'new';
  // `id` is a stable tiebreaker for threads created within the same timestamp.
  const order = sort === 'top' ? TOP_ORDER : sort === 'hot' ? HOT_ORDER : [...page.order, ['id', 'DESC']];
  const { rows, meta } = await paginate(ForumThread, { where: visibleThreadWhere(query, actor) }, { ...page, order });
  return { rows: await serializeThreads(rows, actor, userId), meta };
};

const findThreadRaw = async (id) => {
  const thread = await ForumThread.findByPk(id);
  if (!thread) throw AppError.notFound('Thread not found');
  return thread;
};

const findThread = async (id, actor, userId = null) => {
  const thread = await ForumThread.findOne({ where: { id, ...visibleThreadWhere({}, actor) } });
  if (!thread) throw AppError.notFound('Thread not found');
  return (await serializeThreads([thread], actor, userId))[0];
};

const listReplies = async (id, page, actor, userId = null) => {
  await findThread(id, actor, userId);
  return engagement.listReplies(id, page, userId);
};

const createReply = async (id, userId, input, req, actor) => {
  const thread = await findThread(id, actor, userId);
  if (thread.isLocked) throw new AppError(403, 'THREAD_LOCKED', 'Thread is locked');
  const reply = await engagement.createReply(id, userId, input, req);
  return engagement.serializeReply(reply, userId);
};

const removeReply = async (id, replyId, actor, req) => {
  const thread = await findThreadRaw(id);
  const reply = await ForumReply.findByPk(replyId);
  if (!reply || String(reply.threadId) !== String(id)) throw AppError.notFound('Reply not found');
  if (!isOwner(reply, actor, 'userId')) {
    try { assertThreadModerator(actor, thread.categoryId); }
    catch (e) { assertForumManager(actor, thread.categoryId, thread); }
  }
  return engagement.deleteReply(reply, req);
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
  listReplies,
  createReply,
  removeReply,
};

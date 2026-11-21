const { Op } = require('sequelize');
const { FeedPost, ForumThread, Report, User } = require('../../db/models');
const { paginate } = require('../../db/helpers');
const AppError = require('../../utils/AppError');
const sanitize = require('../../utils/sanitize');
const audit = require('../../services/audit');
const { notify } = require('../../services/notify');
const roles = require('../roles/roles.service');

const isGlobalModerator = (actor) => !!actor && (roles.isAdmin(actor) || roles.hasRole(actor, 'moderator') || roles.hasRole(actor, 'post_moderator'));

const scopedCategoryIds = (actor) => (actor?.grants || [])
  .filter((g) => ['forum_moderator', 'forum_owner'].includes(g.role) && g.scopeType === 'forum_category')
  .map((g) => g.scopeId);

const assertModerator = (actor) => {
  if (!actor) throw AppError.unauthorized();
  if (isGlobalModerator(actor) || scopedCategoryIds(actor).length) return true;
  throw AppError.forbidden();
};

const assertCanModerateThread = async (actor, categoryId) => {
  if (isGlobalModerator(actor)) return;
  if (scopedCategoryIds(actor).map(String).includes(String(categoryId))) return;
  throw AppError.forbidden();
};

const reportCategoryId = async (report) => {
  if (report.targetType === 'forum_thread') {
    const thread = await ForumThread.findByPk(report.targetId, { attributes: ['categoryId'] });
    return thread ? thread.categoryId : null;
  }
  if (report.targetType === 'feed_post') {
    const post = await FeedPost.findByPk(report.targetId, { attributes: ['forumCategoryId'] });
    return post ? post.forumCategoryId : null;
  }
  return null;
};

const createReport = async (userId, input, req) => {
  let reportedUserId = null;
  if (input.targetType === 'feed_post') {
    const post = await FeedPost.findByPk(input.targetId);
    if (!post) throw AppError.notFound('Post not found');
    reportedUserId = post.authorId;
  } else if (input.targetType === 'forum_thread') {
    const thread = await ForumThread.findByPk(input.targetId);
    if (!thread) throw AppError.notFound('Thread not found');
    reportedUserId = thread.creatorId;
  } else if (input.targetType === 'user') {
    reportedUserId = input.targetId;
  }
  if (reportedUserId && String(reportedUserId) === String(userId)) throw AppError.badRequest('You cannot report your own content');
  const report = await Report.create({
    reporterId: userId,
    reportedUserId,
    targetType: input.targetType,
    targetId: input.targetId,
    category: input.category,
    reason: sanitize.plain(input.reason, 2000),
  });
  audit.record(req, 'report.create', 'report', report.id, { targetType: input.targetType, targetId: input.targetId });
  return report;
};

const reportWhere = async (query, actor) => {
  const where = { ...(query.status && { status: query.status }) };
  if (isGlobalModerator(actor)) return where;
  const categoryIds = scopedCategoryIds(actor);
  const [threads, posts] = await Promise.all([
    ForumThread.findAll({ where: { categoryId: { [Op.in]: categoryIds } }, attributes: ['id'] }),
    FeedPost.findAll({ where: { forumCategoryId: { [Op.in]: categoryIds } }, attributes: ['id'] }),
  ]);
  where[Op.or] = [
    { targetType: 'forum_thread', targetId: { [Op.in]: threads.map((t) => t.id) } },
    { targetType: 'feed_post', targetId: { [Op.in]: posts.map((p) => p.id) } },
  ];
  return where;
};

const listReports = async (query, page, actor) => {
  assertModerator(actor);
  return paginate(Report, { where: await reportWhere(query, actor), order: [['status', 'ASC'], ['createdAt', 'ASC']] }, page);
};

const resolveReport = async (id, actor, input, req) => {
  assertModerator(actor);
  const report = await Report.findByPk(id);
  if (!report) throw AppError.notFound('Report not found');
  await assertCanModerateThread(actor, await reportCategoryId(report));
  const updated = await report.update({
    status: input.status,
    reviewedBy: actor.id,
    resolutionNote: input.resolutionNote ? sanitize.plain(input.resolutionNote, 2000) : null,
    resolvedAt: new Date(),
  });
  audit.record(req, 'report.resolve', 'report', id, { status: input.status });
  await notify(report.reporterId, 'report.resolved', { reportId: id, status: input.status });
  return updated;
};

const moderateFeedPost = async (id, actor, input, req) => {
  assertModerator(actor);
  const post = await FeedPost.findByPk(id);
  if (!post) throw AppError.notFound('Post not found');
  await assertCanModerateThread(actor, post.forumCategoryId);
  const patch = { moderatedBy: actor.id, moderatedAt: new Date() };
  if (input.moderationStatus) patch.moderationStatus = input.moderationStatus;
  if ('isPinned' in input) patch.isPinned = input.isPinned;
  if ('isLocked' in input) patch.isLocked = input.isLocked;
  if ('moderationReason' in input) patch.moderationReason = input.moderationReason ? sanitize.plain(input.moderationReason, 500) : null;
  const updated = await post.update(patch);
  if (post.forumThreadId) {
    await ForumThread.update({
      moderationStatus: patch.moderationStatus || post.moderationStatus,
      ...('isPinned' in patch && { isPinned: patch.isPinned }),
      ...('isLocked' in patch && { isLocked: patch.isLocked }),
      moderatedBy: actor.id,
      moderatedAt: patch.moderatedAt,
      moderationReason: patch.moderationReason,
    }, { where: { id: post.forumThreadId } });
  }
  audit.record(req, 'post.moderate', 'feed_post', id, patch);
  await notify(post.authorId, 'post.moderated', { postId: id, ...patch });
  return updated;
};

const listModerators = async (actor) => {
  assertModerator(actor);
  const [postMods, forumMods, forumOwners] = await Promise.all([
    roles.activeGrants('post_moderator'),
    roles.activeGrants('forum_moderator'),
    roles.activeGrants('forum_owner'),
  ]);
  const users = await User.findAll({ where: { id: [...new Set([...postMods, ...forumMods, ...forumOwners].map((g) => g.id))] }, attributes: ['id', 'username', 'displayName'] });
  return users.map((u) => ({
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    postModerator: postMods.some((g) => String(g.id) === String(u.id)),
    forumOwner: forumOwners.some((g) => String(g.id) === String(u.id)),
    forums: [...forumMods, ...forumOwners]
      .filter((g) => String(g.id) === String(u.id))
      .map((g) => ({ categoryId: String(g.scopeId), assignedAt: g.assignedAt, role: g.role })),
  }));
};

module.exports = {
  createReport,
  listReports,
  resolveReport,
  moderateFeedPost,
  listModerators,
};

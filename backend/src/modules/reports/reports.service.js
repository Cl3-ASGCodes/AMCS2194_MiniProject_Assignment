const crypto = require('crypto');
const { Op, QueryTypes } = require('sequelize');
const {
  FeedPost,
  ForumThread,
  ModerationEvidence,
  ModerationLegalCaseItem,
  ModerationViolation,
  Report,
  User,
  sequelize,
} = require('../../db/models');
const { paginate, withTransaction } = require('../../db/helpers');
const AppError = require('../../utils/AppError');
const sanitize = require('../../utils/sanitize');
const audit = require('../../services/audit');
const cache = require('../../services/cache');
const { notify } = require('../../services/notify');
const { setStatus } = require('../../services/userStatus');
const i18n = require('../../utils/i18n');
const tokens = require('../../utils/tokens');
const { invalidateAccount } = require('../../middleware/guards');
const roles = require('../roles/roles.service');

const AUTO_BAN_COUNT = 3;
const AUTO_BAN_WINDOW_DAYS = 90;
const DAY = 86_400_000;

// Table and column names are fixed here. Never accept SQL identifiers from the client.
const TARGETS = {
  content: { table: 'contents', id: 'content_id', owner: 'creator_id' },
  artwork: { table: 'artwork_posts', id: 'artwork_id', owner: 'creator_id' },
  feed_post: { table: 'feed_posts', id: 'post_id', owner: 'author_id' },
  forum_thread: { table: 'forum_threads', id: 'thread_id', owner: 'creator_id' },
  user: { table: 'users', id: 'user_id', owner: 'user_id' },
};

const isGlobalModerator = (actor) => !!actor && (
  roles.isAdmin(actor) || roles.hasRole(actor, 'moderator') || roles.hasRole(actor, 'post_moderator')
);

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

const reportWhere = async (filters = {}, actor) => {
  const where = {};
  if (filters.status) where.status = filters.status;
  if (filters.category) where.category = filters.category;
  if (filters.targetType) where.targetType = filters.targetType;
  if (!actor || isGlobalModerator(actor)) return where;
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

const hashJson = (value) => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');

const snapshotTarget = async (report, options = {}) => {
  if (report.targetType === 'feed_post') {
    const post = await FeedPost.findByPk(report.targetId, { transaction: options.transaction });
    if (!post) return { targetType: report.targetType, targetId: report.targetId, missing: true };
    return {
      targetType: report.targetType,
      targetId: post.id,
      authorId: post.authorId,
      contentId: post.contentId,
      artworkId: post.artworkId,
      postContent: post.postContent,
      mediaUrl: post.mediaUrl,
      requiredTierId: post.requiredTierId,
      moderationStatus: post.moderationStatus,
      createdAt: post.createdAt,
    };
  }
  if (report.targetType === 'forum_thread') {
    const thread = await ForumThread.findByPk(report.targetId, { transaction: options.transaction });
    if (!thread) return { targetType: report.targetType, targetId: report.targetId, missing: true };
    return {
      targetType: report.targetType,
      targetId: thread.id,
      creatorId: thread.creatorId,
      categoryId: thread.categoryId,
      title: thread.title,
      threadBody: thread.threadBody,
      moderationStatus: thread.moderationStatus,
      createdAt: thread.createdAt,
    };
  }
  if (report.targetType === 'user') {
    const user = await User.findByPk(report.targetId, {
      attributes: ['id', 'username', 'displayName', 'bio', 'avatarUrl', 'accountStatus'],
      transaction: options.transaction,
    });
    if (!user) return { targetType: report.targetType, targetId: report.targetId, missing: true };
    return user.toJSON();
  }
  return { targetType: report.targetType, targetId: report.targetId };
};

const createEvidenceForReport = async (report, actorId, input = {}, options = {}) => {
  const snapshot = await snapshotTarget(report, options);
  const note = input.note ? sanitize.plain(input.note, 2000) : null;
  return ModerationEvidence.create({
    reportId: report.id,
    kind: input.kind || 'text_snapshot',
    title: input.title ? sanitize.plain(input.title, 255) : `${report.category} snapshot`,
    contentSnapshot: JSON.stringify(snapshot),
    storageKey: input.storageKey ? sanitize.plain(input.storageKey, 512) : null,
    sha256: hashJson(snapshot),
    capturedBy: actorId || null,
    capturedAt: new Date(),
    legalHold: true,
    metadata: { auto: !actorId, category: report.category, note },
  }, options);
};

const getTarget = async (targetType, targetId, { transaction, forUpdate = false } = {}) => {
  const spec = TARGETS[targetType];
  if (!spec) throw AppError.badRequest('Unsupported report target');
  const rows = await sequelize.query(
    `SELECT ${spec.id} AS targetId, ${spec.owner} AS ownerId FROM ${spec.table} WHERE ${spec.id} = :targetId LIMIT 1${forUpdate ? ' FOR UPDATE' : ''}`,
    { replacements: { targetId }, type: QueryTypes.SELECT, transaction },
  );
  if (!rows.length) throw AppError.notFound('Reported content was not found');
  return { ...rows[0], targetId: Number(rows[0].targetId), ownerId: Number(rows[0].ownerId), spec };
};

const getById = async (id, actor = null) => {
  if (actor) assertModerator(actor);
  const report = await Report.findByPk(id);
  if (!report) throw AppError.notFound('Report not found');
  if (actor) await assertCanModerateThread(actor, await reportCategoryId(report));
  return report;
};

exports.create = async (req, userId, input) => {
  const { resolveUserId } = require('../users/userTag');
  if (input.targetType === 'user') input = { ...input, targetId: await resolveUserId(input.targetId, userId) };
  else if (typeof input.targetId === 'string' && /^\d+$/.test(input.targetId.trim())) input = { ...input, targetId: Number(input.targetId) };
  const reportedTagInput = input.reportedUser ?? input.reportedUserId;
  const resolvedReportedUserId = reportedTagInput !== undefined ? await resolveUserId(reportedTagInput, userId) : undefined;
  // Lock the target row so two simultaneous submissions for the same target cannot both pass the duplicate check.
  const report = await sequelize.transaction(async (transaction) => {
    const target = await getTarget(input.targetType, input.targetId, { transaction, forUpdate: true });
    const reportedUserId = resolvedReportedUserId || target.ownerId;
    if (Number(reportedUserId) === Number(userId)) throw AppError.forbidden('You cannot report your own content');

    const duplicate = await Report.findOne({
      where: {
        reporterId: userId,
        targetType: input.targetType,
        targetId: input.targetId,
        status: { [Op.in]: ['open', 'reviewing'] },
      },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (duplicate) throw AppError.conflict('You already have an open report for this target');

    const created = await Report.create({
      reporterId: userId,
      reportedUserId,
      targetType: input.targetType,
      targetId: input.targetId,
      category: input.category,
      reason: sanitize.plain(input.reason, 2000),
      status: 'open',
    }, { transaction });

    if (['copyright', 'scam'].includes(input.category)) {
      await createEvidenceForReport(created, null, {}, { transaction });
    }
    return created;
  });

  await audit.record(req, 'report.create', 'report', report.id, {
    targetType: report.targetType,
    targetId: report.targetId,
    category: report.category,
  });
  if (report.reportedUserId) {
    const reported = await User.findByPk(report.reportedUserId, { attributes: ['id', 'username', 'displayName'] });
    if (reported && typeof report.setDataValue === 'function') {
      report.setDataValue('reportedUser', { id: reported.id, username: reported.username, displayName: reported.displayName });
    }
  }
  return report;
};

const attachReportedUsers = async (rows) => {
  const ids = [...new Set((rows || []).map((r) => r.reportedUserId).filter(Boolean))];
  if (!ids.length) return rows;
  const users = await User.findAll({ where: { id: ids }, attributes: ['id', 'username', 'displayName'] });
  const byId = new Map(users.map((u) => [String(u.id), { id: u.id, username: u.username, displayName: u.displayName }]));
  (rows || []).forEach((row) => {
    if (typeof row.setDataValue === 'function') row.setDataValue('reportedUser', byId.get(String(row.reportedUserId)) || null);
  });
  return rows;
};

exports.listMine = async (userId, page, filters = {}) => {
  const where = { reporterId: userId };
  if (filters.status) where.status = filters.status;
  if (filters.category) where.category = filters.category;
  if (filters.targetType) where.targetType = filters.targetType;
  const result = await paginate(Report, { where }, page);
  result.rows = await attachReportedUsers(result.rows);
  return result;
};

exports.listQueue = async (page, filters = {}, actor = null) => {
  assertModerator(actor);
  const result = await paginate(Report, { where: await reportWhere(filters, actor) }, page);
  result.rows = await attachReportedUsers(result.rows);
  return result;
};

exports.getById = getById;

exports.updateStatus = async (req, id, input) => {
  const actor = req.actor || req.user;
  assertModerator(actor);
  const report = await Report.findByPk(id);
  if (!report) throw AppError.notFound('Report not found');
  await assertCanModerateThread(actor, await reportCategoryId(report));

  const terminal = ['resolved', 'dismissed'].includes(input.status);
  await report.update({
    status: input.status,
    reviewedBy: actor.id,
    resolutionNote: input.resolutionNote == null ? report.resolutionNote : sanitize.plain(input.resolutionNote, 2000),
    resolvedAt: terminal ? new Date() : null,
  });
  await audit.record(req, 'report.resolve', 'report', report.id, { status: input.status, category: report.category });
  await notify(report.reporterId, 'report.resolved', { reportId: report.id, status: input.status }).catch(() => null);
  return report;
};

const findRecipient = async (userId, options = {}) => {
  if (!userId) return null;
  return User.findByPk(userId, { attributes: ['id', 'username', 'language', 'email'], transaction: options.transaction });
};

const notifyActor = async (user, type, payload, textKey, vars, url, options = {}) => {
  if (!user) return;
  const text = i18n.t(user.language || 'en', textKey, vars);
  await notify(user.id, type, { ...payload, text }, { email: { text, url }, transaction: options.transaction }).catch(() => null);
};

const removeReportContent = async (report, actor, note, req, options = {}) => {
  const reason = note ? sanitize.plain(note, 500) : null;
  const moderatedAt = new Date();
  if (report.targetType === 'feed_post') {
    const post = await FeedPost.findByPk(report.targetId, options);
    if (!post) return;
    await post.update({ moderationStatus: 'removed', moderatedBy: actor.id, moderatedAt, moderationReason: reason }, options);
    if (post.forumThreadId) {
      await ForumThread.update(
        { moderationStatus: 'removed', moderatedBy: actor.id, moderatedAt, moderationReason: reason },
        { ...options, where: { id: post.forumThreadId } },
      );
    }
    audit.record(req, 'post.moderate', 'feed_post', post.id, { moderationStatus: 'removed', moderationReason: reason });
  } else if (report.targetType === 'forum_thread') {
    const thread = await ForumThread.findByPk(report.targetId, options);
    if (!thread) return;
    await thread.update({ moderationStatus: 'removed', moderatedBy: actor.id, moderatedAt, moderationReason: reason }, options);
    await FeedPost.update(
      { moderationStatus: 'removed', moderatedBy: actor.id, moderatedAt, moderationReason: reason },
      { ...options, where: { forumThreadId: thread.id } },
    );
    audit.record(req, 'forum.thread.moderate', 'forum_thread', thread.id, { moderationStatus: 'removed', moderationReason: reason });
  } else if (report.targetType === 'content') {
    await sequelize.query('UPDATE contents SET status = \'removed\' WHERE content_id = :id', {
      replacements: { id: report.targetId },
      transaction: options.transaction,
    });
  } else if (report.targetType === 'artwork') {
    await sequelize.query('UPDATE artwork_posts SET visibility = \'private\' WHERE artwork_id = :id', {
      replacements: { id: report.targetId },
      transaction: options.transaction,
    });
  }
  await cache.invalidateContentCache();
};

const applyAdvancedAction = async (req, id, actor, input) => withTransaction(async (transaction) => {
  assertModerator(actor);
  if (['suspend', 'ban'].includes(input.action) && !roles.isAdmin(actor)) throw AppError.forbidden();

  const report = await Report.findByPk(id, { transaction });
  if (!report) throw AppError.notFound('Report not found');
  await assertCanModerateThread(actor, await reportCategoryId(report));

  const note = input.resolutionNote ? sanitize.plain(input.resolutionNote, 2000) : null;
  const now = new Date();
  let violation = null;
  let violationCount = 0;
  let actionTaken = 'none';
  let accountStatus = null;

  if (input.decision === 'confirm_violation') {
    if (!report.reportedUserId) throw AppError.badRequest('Report has no attributed user');
    const existing = await ModerationViolation.findOne({ where: { reportId: id }, transaction });
    if (existing) throw AppError.conflict('Violation already recorded');
  }

  const updated = await report.update({
    status: input.decision === 'confirm_violation' ? 'resolved' : 'dismissed',
    reviewedBy: actor.id,
    resolutionNote: note,
    resolvedAt: now,
  }, { transaction });

  if (input.decision === 'confirm_violation') {
    actionTaken = input.action || 'none';
    violation = await ModerationViolation.create({
      userId: report.reportedUserId,
      reportId: id,
      violationType: input.violationType || report.category,
      severity: input.severity || 'medium',
      actionTaken,
      confirmedBy: actor.id,
      confirmedAt: now,
      resolutionNote: note,
    }, { transaction });

    if (actionTaken === 'remove_content') await removeReportContent(report, actor, note, req, { transaction });
    if (['suspend', 'ban'].includes(actionTaken)) {
      await setStatus(report.reportedUserId, actor.id, actionTaken === 'ban' ? 'banned' : 'suspended', req, {
        action: 'moderation.user_status',
        details: { reportId: id, violationId: violation.id },
      }, { transaction });
    }

    const from = new Date(now.getTime() - AUTO_BAN_WINDOW_DAYS * DAY);
    violationCount = await ModerationViolation.count({
      where: { userId: report.reportedUserId, confirmedAt: { [Op.gte]: from } },
      transaction,
    });
    const target = await findRecipient(report.reportedUserId, { transaction });
    const freshTarget = target ? await User.findByPk(target.id, { attributes: ['id', 'accountStatus'], transaction }) : null;
    accountStatus = freshTarget?.accountStatus || null;

    if (violationCount >= AUTO_BAN_COUNT && freshTarget && freshTarget.accountStatus !== 'banned') {
      await setStatus(freshTarget.id, actor.id, 'banned', req, {
        action: 'moderation.auto_ban',
        details: { reportId: id, violationId: violation.id, violationCount, windowDays: AUTO_BAN_WINDOW_DAYS },
      }, { transaction });
      actionTaken = 'ban';
      accountStatus = 'banned';
      await violation.update({ actionTaken }, { transaction });
    }

    await notifyActor(
      await findRecipient(report.reporterId, { transaction }),
      'report.resolved',
      { reportId: id, status: updated.status },
      'moderation.notify.reporter',
      { reportId: id, status: updated.status },
      '/reports',
      { transaction },
    );
    const actionLabel = i18n.t(target?.language || 'en', `moderation.action.${actionTaken}`);
    await notifyActor(
      target,
      'violation.confirmed',
      { reportId: id, violationId: violation.id, category: violation.violationType, count: violationCount, actionTaken },
      'moderation.notify.violation',
      { category: violation.violationType, count: violationCount, action: actionLabel },
      '/profile',
      { transaction },
    );
  } else {
    await notifyActor(
      await findRecipient(report.reporterId, { transaction }),
      'report.resolved',
      { reportId: id, status: updated.status },
      'moderation.notify.reporter',
      { reportId: id, status: updated.status },
      '/reports',
      { transaction },
    );
  }

  audit.record(req, 'report.action', 'report', id, {
    decision: input.decision,
    action: actionTaken,
    category: report.category,
    violationId: violation?.id || null,
    violationCount,
  });

  return { report: updated, violation, violationCount, actionTaken, accountStatus };
});

exports.runAction = async (req, id, input) => {
  const actor = req.actor || req.user;
  if ('decision' in input) {
    return applyAdvancedAction(req, id, actor, input);
  }

  assertModerator(actor);
  const report = await getById(id, actor);
  if (report.status !== 'reviewing') throw AppError.conflict('Move the report to reviewing before taking an action');

  let note = input.resolutionNote ? sanitize.plain(input.resolutionNote, 2000) : '';
  const ownerId = Number(report.reportedUserId || 0);

  if (input.action === 'takedown') {
    await removeReportContent(report, actor, note, req);
    note = note || 'Reported content was taken down.';
  } else if (input.action === 'warning') {
    if (!ownerId) throw AppError.conflict('The reported user is no longer available');
    await notify(ownerId, 'moderation.warning', { reportId: report.id, targetType: report.targetType, targetId: report.targetId }).catch(() => null);
    note = note || 'A community-guideline warning was issued.';
  } else if (input.action === 'suspend') {
    if (!ownerId) throw AppError.conflict('The reported user is no longer available');
    const account = await User.findByPk(ownerId);
    if (!account) throw AppError.notFound('Reported user not found');
    if (account.role === 'admin') throw AppError.forbidden('An administrator account cannot be suspended through this report action');
    await account.update({ accountStatus: 'suspended' });
    await tokens.revokeAllForUser(ownerId);
    await invalidateAccount(ownerId);
    await notify(ownerId, 'moderation.suspended', { reportId: report.id }).catch(() => null);
    note = note || 'The reported account was suspended.';
  }

  await report.update({ status: 'resolved', reviewedBy: actor.id, resolutionNote: note, resolvedAt: new Date() });
  await audit.record(req, 'report.action', 'report', report.id, { action: input.action, targetType: report.targetType, targetId: report.targetId });
  await notify(report.reporterId, 'report.resolved', { reportId: report.id, status: 'resolved', action: input.action }).catch(() => null);
  return report;
};

exports.delete = async (req, id) => {
  const actor = req.actor || req.user;
  const report = await Report.findByPk(id);
  if (!report) throw AppError.notFound('Report not found');

  const privileged = isGlobalModerator(actor) || scopedCategoryIds(actor).length > 0;
  if (!privileged && Number(report.reporterId) !== Number(req.user.id)) throw AppError.forbidden();
  if (!privileged && report.status !== 'open') throw AppError.conflict('Only an open report can be deleted by its reporter');
  if (privileged) await assertCanModerateThread(actor, await reportCategoryId(report));

  await report.destroy();
  await audit.record(req, 'report.delete', 'report', id, { status: report.status });
  return { deleted: true };
};

const legalHoldReportIds = async (userId) => {
  const userReports = await Report.findAll({ where: { reporterId: userId }, attributes: ['id'] });
  const ids = userReports.map((r) => r.id);
  if (!ids.length) return [];

  const [ev, vio, legal] = await Promise.all([
    ModerationEvidence.findAll({ where: { reportId: { [Op.in]: ids } }, attributes: ['reportId'] }),
    ModerationViolation.findAll({ where: { reportId: { [Op.in]: ids } }, attributes: ['reportId'] }),
    ModerationLegalCaseItem.findAll({ where: { reportId: { [Op.in]: ids } }, attributes: ['reportId'] }),
  ]);
  return [...new Set([...ev, ...vio, ...legal].map((row) => String(row.reportId)))];
};

exports.hasLegalHoldReports = async (userId) => (await legalHoldReportIds(userId)).length > 0;

// Keep audit history and legal-hold reports while allowing the retention worker to erase unlinked personal report data.
exports.purgeUser = async (userId) => {
  const holdIds = await legalHoldReportIds(userId);
  const deleteWhere = holdIds.length
    ? { reporterId: userId, id: { [Op.notIn]: holdIds } }
    : { reporterId: userId };
  await Report.destroy({ where: deleteWhere });
  await Report.update({ reportedUserId: null }, { where: { reportedUserId: userId } });
  await Report.update({ reviewedBy: null }, { where: { reviewedBy: userId } });
};

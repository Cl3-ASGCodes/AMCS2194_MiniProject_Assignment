const crypto = require('crypto');
const { Op } = require('sequelize');
const {
  AuditLog,
  FeedPost,
  ForumThread,
  ModerationEvidence,
  ModerationLegalCase,
  ModerationLegalCaseItem,
  ModerationViolation,
  Report,
  User,
} = require('../../db/models');
const { paginate, withTransaction } = require('../../db/helpers');
const AppError = require('../../utils/AppError');
const sanitize = require('../../utils/sanitize');
const audit = require('../../services/audit');
const cache = require('../../services/cache');
const { notify } = require('../../services/notify');
const { setStatus } = require('../../services/userStatus');
const i18n = require('../../utils/i18n');
const roles = require('../roles/roles.service');

const AUTO_BAN_COUNT = 3;
const AUTO_BAN_WINDOW_DAYS = 90;
const DAY = 86_400_000;

const isGlobalModerator = (actor) => !!actor && (roles.isAdmin(actor) || roles.hasRole(actor, 'moderator') || roles.hasRole(actor, 'post_moderator'));

const scopedCategoryIds = (actor) => (actor?.grants || [])
  .filter((g) => ['forum_moderator', 'forum_owner'].includes(g.role) && g.scopeType === 'forum_category')
  .map((g) => g.scopeId);

const assertModerator = (actor) => {
  if (!actor) throw AppError.unauthorized();
  if (isGlobalModerator(actor) || scopedCategoryIds(actor).length) return true;
  throw AppError.forbidden();
};

const assertAdmin = (actor) => {
  if (!actor) throw AppError.unauthorized();
  if (!roles.isAdmin(actor)) throw AppError.forbidden();
  return true;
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
    storageKey: input.storageKey ? sanitize.plain(input.storageKey, 2048) : null,
    sha256: hashJson(snapshot),
    capturedBy: actorId || null,
    capturedAt: new Date(),
    legalHold: true,
    metadata: { auto: !actorId, category: report.category, note },
  }, options);
};

const createReport = async (userId, input, req) => {
  const { resolveUserId } = require('../users/userTag');
  if (input.targetType === 'user') input = { ...input, targetId: await resolveUserId(input.targetId, userId) };
  else if (typeof input.targetId === 'string' && /^\d+$/.test(input.targetId.trim())) input = { ...input, targetId: Number(input.targetId) };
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
    const user = await User.findByPk(input.targetId, { attributes: ['id'] });
    if (!user) throw AppError.notFound('User not found');
    reportedUserId = input.targetId;
  } else if (input.reportedUser || input.reportedUserId) {
    reportedUserId = await resolveUserId(input.reportedUser ?? input.reportedUserId, userId);
    const user = await User.findByPk(reportedUserId, { attributes: ['id'] });
    if (!user) throw AppError.notFound('Reported user not found');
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
  if (['copyright', 'scam'].includes(input.category)) await createEvidenceForReport(report, null);
  audit.record(req, 'report.create', 'report', report.id, { targetType: input.targetType, targetId: input.targetId, category: input.category });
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
  return paginate(Report, { where: await reportWhere(query, actor) }, page);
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
  audit.record(req, 'report.resolve', 'report', id, { status: input.status, category: report.category });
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
  await cache.invalidateContentCache();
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

const findRecipient = async (userId, options = {}) => {
  if (!userId) return null;
  return User.findByPk(userId, { attributes: ['id', 'username', 'language', 'email'], transaction: options.transaction });
};

const notifyActor = async (user, type, payload, textKey, vars, url, options = {}) => {
  if (!user) return;
  const text = i18n.t(user.language || 'en', textKey, vars);
  await notify(user.id, type, { ...payload, text }, { email: { text, url }, transaction: options.transaction });
};

const removeReportContent = async (report, actor, note, req, options = {}) => {
  const reason = note ? sanitize.plain(note, 500) : null;
  const moderatedAt = new Date();
  if (report.targetType === 'feed_post') {
    const post = await FeedPost.findByPk(report.targetId, options);
    if (!post) return;
    await post.update({ moderationStatus: 'removed', moderatedBy: actor.id, moderatedAt, moderationReason: reason }, options);
    if (post.forumThreadId) {
      await ForumThread.update({ moderationStatus: 'removed', moderatedBy: actor.id, moderatedAt, moderationReason: reason }, { ...options, where: { id: post.forumThreadId } });
    }
    audit.record(req, 'post.moderate', 'feed_post', post.id, { moderationStatus: 'removed', moderationReason: reason });
  } else if (report.targetType === 'forum_thread') {
    const thread = await ForumThread.findByPk(report.targetId, options);
    if (!thread) return;
    await thread.update({ moderationStatus: 'removed', moderatedBy: actor.id, moderatedAt, moderationReason: reason }, options);
    await FeedPost.update({ moderationStatus: 'removed', moderatedBy: actor.id, moderatedAt, moderationReason: reason }, { ...options, where: { forumThreadId: thread.id } });
    audit.record(req, 'forum.thread.moderate', 'forum_thread', thread.id, { moderationStatus: 'removed', moderationReason: reason });
  }
  await cache.invalidateContentCache();
};

const applyReportAction = async (id, actor, input, req) => withTransaction(async (transaction) => {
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
      '/moderation',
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
      '/moderation',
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

  return {
    report: updated,
    violation,
    violationCount,
    actionTaken,
    accountStatus,
  };
});

const preserveEvidence = async (id, actor, input, req) => {
  assertAdmin(actor);
  const report = await Report.findByPk(id);
  if (!report) throw AppError.notFound('Report not found');
  const evidence = await createEvidenceForReport(report, actor.id, input);
  audit.record(req, 'evidence.preserve', 'report', id, { evidenceId: evidence.id, kind: evidence.kind });
  return evidence;
};

const listViolations = async (query, page, actor) => {
  assertModerator(actor);
  const where = {};
  if (query.userId) where.userId = query.userId;
  if (query.category) where.violationType = query.category;
  if (query.from || query.to) {
    where.confirmedAt = {
      ...(query.from && { [Op.gte]: new Date(query.from) }),
      ...(query.to && { [Op.lte]: new Date(query.to) }),
    };
  }
  const { rows, meta } = await paginate(ModerationViolation, { where }, page);
  const windowStart = new Date(Date.now() - AUTO_BAN_WINDOW_DAYS * DAY);
  const [total, recent] = await Promise.all([
    ModerationViolation.count({ where: query.userId ? { userId: query.userId } : {} }),
    ModerationViolation.count({ where: { ...(query.userId && { userId: query.userId }), confirmedAt: { [Op.gte]: windowStart } } }),
  ]);
  return { rows, meta, summary: { total, recent, windowDays: AUTO_BAN_WINDOW_DAYS, banThreshold: AUTO_BAN_COUNT } };
};

const myViolations = async (userId) => {
  const where = { userId };
  const windowStart = new Date(Date.now() - AUTO_BAN_WINDOW_DAYS * DAY);
  const [count, recent, latest, user] = await Promise.all([
    ModerationViolation.count({ where }),
    ModerationViolation.count({ where: { ...where, confirmedAt: { [Op.gte]: windowStart } } }),
    ModerationViolation.findOne({ where, order: [['confirmedAt', 'DESC']] }),
    User.findByPk(userId, { attributes: ['id', 'accountStatus'] }),
  ]);
  return {
    count,
    recent,
    windowDays: AUTO_BAN_WINDOW_DAYS,
    banThreshold: AUTO_BAN_COUNT,
    accountStatus: user?.accountStatus || null,
    latest: latest ? {
      id: latest.id,
      category: latest.violationType,
      actionTaken: latest.actionTaken,
      confirmedAt: latest.confirmedAt,
      resolutionNote: latest.resolutionNote,
    } : null,
  };
};

const buildLegalSnapshot = async (reportIds, actor, title, reference) => {
  const reports = await Report.findAll({ where: { id: { [Op.in]: reportIds } }, order: [['id', 'ASC']] });
  if (reports.length !== reportIds.length) throw AppError.badRequest('One or more reports were not found');
  const [evidence, violations] = await Promise.all([
    ModerationEvidence.findAll({ where: { reportId: { [Op.in]: reportIds } }, order: [['id', 'ASC']] }),
    ModerationViolation.findAll({ where: { reportId: { [Op.in]: reportIds } }, order: [['id', 'ASC']] }),
  ]);
  const userIds = [...new Set(reports.map((r) => r.reportedUserId).filter(Boolean))];
  const users = userIds.length
    ? await User.findAll({ where: { id: { [Op.in]: userIds } }, attributes: ['id', 'username', 'displayName', 'email', 'accountStatus'] })
    : [];
  const userMap = new Map(users.map((u) => [String(u.id), u.toJSON()]));
  const evidenceByReport = new Map();
  for (const item of evidence) {
    const key = String(item.reportId);
    if (!evidenceByReport.has(key)) evidenceByReport.set(key, []);
    evidenceByReport.get(key).push(item.toJSON());
  }
  const violationByReport = new Map(violations.map((item) => [String(item.reportId), item.toJSON()]));
  const auditTrail = await AuditLog.findAll({
    where: {
      [Op.or]: [
        { targetType: 'report', targetId: { [Op.in]: reportIds.map(String) } },
        { targetType: 'evidence', targetId: { [Op.in]: evidence.map((item) => String(item.id)) } },
      ],
    },
    order: [['createdAt', 'ASC']],
    limit: 1000,
  });
  return {
    reference,
    title: title || `Legal case ${reference}`,
    generatedAt: new Date().toISOString(),
    generatedBy: { id: actor.id, username: actor.username, displayName: actor.displayName },
    reports: reports.map((report) => ({
      ...report.toJSON(),
      reportedUser: userMap.get(String(report.reportedUserId)) || null,
      violation: violationByReport.get(String(report.id)) || null,
      evidence: evidenceByReport.get(String(report.id)) || [],
    })),
    auditTrail: auditTrail.map((row) => row.toJSON()),
  };
};

const createLegalCase = async (actor, input, req) => withTransaction(async (transaction) => {
  assertAdmin(actor);
  const reportIds = input.reportIds.map(Number);
  const reference = `LEGAL-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const snapshot = await buildLegalSnapshot(reportIds, actor, input.title, reference);
  const snapshotJson = JSON.stringify(snapshot);
  const legalCase = await ModerationLegalCase.create({
    caseReference: reference,
    title: snapshot.title,
    status: 'prepared',
    snapshotJson,
    sha256: hashJson(snapshot),
    createdBy: actor.id,
  }, { transaction });
  const items = [
    ...reportIds.map((reportId) => ({ caseId: legalCase.id, reportId, evidenceId: null })),
    ...snapshot.reports.flatMap((report) => (report.evidence || []).map((evidence) => ({
      caseId: legalCase.id,
      reportId: report.id,
      evidenceId: evidence.id,
    }))),
  ];
  if (items.length) await ModerationLegalCaseItem.bulkCreate(items, { transaction });
  audit.record(req, 'legal.case.create', 'legal_case', legalCase.id, { reference, reportIds });
  return legalCase;
});

const listLegalCases = async (query, page, actor) => {
  assertAdmin(actor);
  const where = query.status ? { status: query.status } : {};
  const { rows, meta } = await paginate(ModerationLegalCase, {
    where,
    attributes: ['id', 'caseReference', 'title', 'status', 'sha256', 'createdAt', 'updatedAt'],
  }, page);
  return { rows, meta };
};

const getLegalCase = async (id, actor) => {
  assertAdmin(actor);
  const legalCase = await ModerationLegalCase.findByPk(id);
  if (!legalCase) throw AppError.notFound('Legal case not found');
  return legalCase;
};

const csvCell = (value) => {
  const text = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  return `"${text.replace(/"/g, '""')}"`;
};

const toLegalCsv = (snapshot) => {
  const header = [
    'caseReference', 'reportId', 'category', 'reason', 'reportedUserId', 'reportedUser',
    'accountStatus', 'reportStatus', 'violationType', 'actionTaken', 'violationCount',
    'evidenceId', 'evidenceKind', 'evidenceTitle', 'sha256', 'capturedAt', 'contentSnapshot', 'auditActions',
  ];
  const rows = [];
  for (const report of snapshot.reports) {
    const auditActions = snapshot.auditTrail
      .filter((row) => row.targetType === 'report' && String(row.targetId) === String(report.id))
      .map((row) => row.action)
      .join('|');
    const base = [
      snapshot.reference,
      report.id,
      report.category,
      report.reason,
      report.reportedUserId,
      report.reportedUser ? report.reportedUser.username || report.reportedUser.displayName : '',
      report.reportedUser?.accountStatus || '',
      report.status,
      report.violation?.violationType || '',
      report.violation?.actionTaken || '',
      report.violation ? 1 : 0,
    ];
    const evidence = Array.isArray(report.evidence) ? report.evidence : [];
    if (!evidence.length) {
      rows.push([...base, '', '', '', '', '', '', auditActions]);
      continue;
    }
    for (const item of evidence) {
      rows.push([
        ...base,
        item.id,
        item.kind,
        item.title,
        item.sha256,
        item.capturedAt,
        item.contentSnapshot,
        auditActions,
      ]);
    }
  }
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
};

const exportLegalCase = async (id, actor, format, req) => {
  const legalCase = await getLegalCase(id, actor);
  const snapshot = JSON.parse(legalCase.snapshotJson);
  audit.record(req, 'legal.case.export', 'legal_case', id, { format });
  if (format === 'csv') {
    return {
      filename: `${legalCase.caseReference}.csv`,
      contentType: 'text/csv; charset=utf-8',
      body: toLegalCsv(snapshot),
    };
  }
  return {
    filename: `${legalCase.caseReference}.json`,
    contentType: 'application/json; charset=utf-8',
    body: JSON.stringify(snapshot, null, 2),
  };
};

module.exports = {
  createReport,
  listReports,
  resolveReport,
  moderateFeedPost,
  listModerators,
  applyReportAction,
  preserveEvidence,
  listViolations,
  myViolations,
  createLegalCase,
  listLegalCases,
  getLegalCase,
  exportLegalCase,
};

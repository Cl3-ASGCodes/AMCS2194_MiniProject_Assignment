const { Op, QueryTypes } = require('sequelize');
const { Report, User, sequelize } = require('../../db/models');
const { paginate } = require('../../db/helpers');
const AppError = require('../../utils/AppError');
const sanitize = require('../../utils/sanitize');
const audit = require('../../services/audit');
const { notify } = require('../../services/notify');
const tokens = require('../../utils/tokens');
const { invalidateAccount } = require('../../middleware/guards');

// Table and column names are fixed here. Never accept SQL identifiers from the client.
const TARGETS = {
  content: { table: 'contents', id: 'content_id', owner: 'creator_id' },
  artwork: { table: 'artwork_posts', id: 'artwork_id', owner: 'creator_id' },
  feed_post: { table: 'feed_posts', id: 'post_id', owner: 'author_id' },
  forum_thread: { table: 'forum_threads', id: 'thread_id', owner: 'creator_id' },
  user: { table: 'users', id: 'user_id', owner: 'user_id' },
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

const getById = async (id) => {
  const report = await Report.findByPk(id);
  if (!report) throw AppError.notFound('Report not found');
  return report;
};

const notifyParties = async (report, type, payload = {}) => {
  const recipients = [...new Set([report.reporterId, report.reportedUserId].filter(Boolean).map(Number))];
  await Promise.all(recipients.map((userId) =>
    notify(userId, type, { reportId: report.id, targetType: report.targetType, targetId: report.targetId, ...payload })
      .catch(() => null),
  ));
};

exports.create = async (req, userId, input) => {
  // Lock the target row so two simultaneous submissions for the same target cannot both pass the duplicate check.
  const report = await sequelize.transaction(async (transaction) => {
    const target = await getTarget(input.targetType, input.targetId, { transaction, forUpdate: true });
    if (target.ownerId === Number(userId)) throw AppError.forbidden('You cannot report your own content');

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

    return Report.create({
      reporterId: userId,
      reportedUserId: target.ownerId,
      targetType: input.targetType,
      targetId: input.targetId,
      category: input.category,
      reason: sanitize.plain(input.reason, 2000),
      status: 'open',
    }, { transaction });
  });

  await notify(report.reportedUserId, 'report.received', { reportId: report.id, category: report.category }).catch(() => null);
  await audit.record(req, 'report.create', 'report', report.id, { targetType: report.targetType, targetId: report.targetId, category: report.category });
  return report;
};

exports.listMine = (userId, page, filters = {}) => {
  const where = { reporterId: userId };
  if (filters.status) where.status = filters.status;
  if (filters.category) where.category = filters.category;
  if (filters.targetType) where.targetType = filters.targetType;
  return paginate(Report, { where }, page);
};

exports.listQueue = (page, filters = {}) => {
  const where = {};
  if (filters.status) where.status = filters.status;
  if (filters.category) where.category = filters.category;
  if (filters.targetType) where.targetType = filters.targetType;
  return paginate(Report, { where }, page);
};

exports.getById = getById;

const TRANSITIONS = { open: ['reviewing'], reviewing: ['resolved', 'dismissed'], resolved: [], dismissed: [] };
exports.updateStatus = async (req, id, input) => {
  const report = await getById(id);
  if (!TRANSITIONS[report.status].includes(input.status)) {
    throw AppError.conflict(`Cannot change a ${report.status} report to ${input.status}`);
  }
  const terminal = ['resolved', 'dismissed'].includes(input.status);
  await report.update({
    status: input.status,
    reviewedBy: req.user.id,
    resolutionNote: input.resolutionNote == null ? report.resolutionNote : sanitize.plain(input.resolutionNote, 2000),
    resolvedAt: terminal ? new Date() : null,
  });
  await audit.record(req, 'report.status', 'report', report.id, { status: input.status });
  await notifyParties(report, 'report.status', { status: input.status });
  return report;
};

const removeTarget = async (report) => {
  const target = await getTarget(report.targetType, report.targetId);
  switch (report.targetType) {
    case 'content':
      await sequelize.query('UPDATE contents SET status = \'removed\' WHERE content_id = :id', { replacements: { id: report.targetId } });
      break;
    case 'artwork':
      // Private visibility removes the artwork from public discovery while preserving the creator's record.
      await sequelize.query('UPDATE artwork_posts SET visibility = \'private\' WHERE artwork_id = :id', { replacements: { id: report.targetId } });
      break;
    case 'feed_post':
      await sequelize.query('DELETE FROM feed_posts WHERE post_id = :id', { replacements: { id: report.targetId } });
      break;
    case 'forum_thread':
      await sequelize.query('DELETE FROM forum_threads WHERE thread_id = :id', { replacements: { id: report.targetId } });
      break;
    case 'user':
      throw AppError.conflict('Use the suspend action for a user account');
    default:
      throw AppError.badRequest('Unsupported report target');
  }
  return target;
};

exports.runAction = async (req, id, input) => {
  const report = await getById(id);
  if (report.status !== 'reviewing') throw AppError.conflict('Move the report to reviewing before taking an action');

  let note = input.resolutionNote ? sanitize.plain(input.resolutionNote, 2000) : '';
  const ownerId = Number(report.reportedUserId || 0);

  if (input.action === 'takedown') {
    await removeTarget(report);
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

  await report.update({ status: 'resolved', reviewedBy: req.user.id, resolutionNote: note, resolvedAt: new Date() });
  await audit.record(req, `report.action.${input.action}`, 'report', report.id, { targetType: report.targetType, targetId: report.targetId });
  await notifyParties(report, 'report.status', { status: 'resolved', action: input.action });
  return report;
};

exports.delete = async (req, id) => {
  const report = await getById(id);
  const privileged = ['moderator', 'admin'].includes(req.user.role);
  if (!privileged && Number(report.reporterId) !== Number(req.user.id)) throw AppError.forbidden();
  if (!privileged && report.status !== 'open') throw AppError.conflict('Only an open report can be deleted by its reporter');
  await report.destroy();
  await audit.record(req, 'report.delete', 'report', id, { status: report.status });
  return { deleted: true };
};

// Keep audit history while allowing the retention worker to erase personal report data.
exports.purgeUser = async (userId) => {
  await Report.destroy({ where: { reporterId: userId } });
  await Report.update({ reportedUserId: null }, { where: { reportedUserId: userId } });
  await Report.update({ reviewedBy: null }, { where: { reviewedBy: userId } });
};

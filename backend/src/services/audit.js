const { AuditLog } = require('../db/models');
const { paginate } = require('../db/helpers');
const logger = require('../utils/logger');

// Never throws: an audit failure must not break the action being audited (it is logged loudly instead).
const log = async ({ actorId, action, targetType, targetId, meta, ip, requestId }) => {
  try {
    return await AuditLog.create({
      actorId: actorId ?? null, action, targetType, targetId: targetId == null ? null : String(targetId),
      meta, ip, requestId,
    });
  } catch (err) {
    logger.error('audit write failed', { action, err: err.message });
    return null;
  }
};

// record(req, 'report.resolve', 'report', 12, { status: 'resolved' })
const record = (req, action, targetType, targetId, meta) =>
  log({ actorId: req.user?.id, action, targetType, targetId, meta, ip: req.ip, requestId: req.id });

const list = ({ actorId, action, targetType, targetId } = {}, page) => {
  const where = {};
  if (actorId) where.actorId = actorId;
  if (action) where.action = action;
  if (targetType) where.targetType = targetType;
  if (targetId) where.targetId = String(targetId);
  return paginate(AuditLog, { where }, page);
};

module.exports = { log, record, list };

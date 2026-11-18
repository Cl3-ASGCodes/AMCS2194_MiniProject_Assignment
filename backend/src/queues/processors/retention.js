const { Op } = require('sequelize');
const cfg = require('../../config/retention');
const models = require('../../db/models');
const events = require('../../services/events');
const logger = require('../../utils/logger');

const daysAgo = (d) => new Date(Date.now() - d * 86400_000);

// Daily sweep. Account erasure: emit user.purge for accounts past their retention window; listeners erase their data
// and the users module removes or anonymises the row. Failures are retried the next day.
module.exports = async () => {
  const { RefreshToken, Notification, AuditLog, User } = models;

  await RefreshToken.destroy({
    where: { [Op.or]: [{ expiresAt: { [Op.lt]: daysAgo(cfg.revokedTokenDays) } }, { revokedAt: { [Op.lt]: daysAgo(cfg.revokedTokenDays) } }] },
  });
  await Notification.destroy({ where: { createdAt: { [Op.lt]: daysAgo(cfg.notificationsDays) } } });
  await AuditLog.destroy({ where: { createdAt: { [Op.lt]: daysAgo(cfg.auditLogDays) } } });

  const hasCountry = !!User.rawAttributes.country;
  const shortest = Math.min(cfg.defaultDays, ...Object.values(cfg.byCountry));
  const candidates = await User.findAll({
    where: {
      accountStatus: 'deleted', deletedAt: { [Op.lt]: daysAgo(shortest) },
      email: { [Op.notLike]: 'deleted+%@acg.invalid' }, // already anonymised rows are finished
    },
    attributes: ['id', 'deletedAt', ...(hasCountry ? ['country'] : [])], limit: 200,
  });

  for (const u of candidates) {
    const days = (hasCountry && cfg.byCountry[u.country]) || cfg.defaultDays;
    if (u.deletedAt > daysAgo(days)) continue;
    // The users module's listener deletes or anonymises the row once every other module has erased its data.
    const ok = await events.emitAsync(events.EVENTS.USER_PURGE, { userId: u.id });
    if (!ok) logger.error('retention: purge incomplete, will retry', { userId: u.id });
  }
};

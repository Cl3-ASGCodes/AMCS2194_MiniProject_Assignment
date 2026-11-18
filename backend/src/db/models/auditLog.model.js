const define = require('../modelBase');
module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'AuditLog', {
    actorId: DataTypes.BIGINT.UNSIGNED,
    action: { type: DataTypes.STRING(64), allowNull: false },
    targetType: DataTypes.STRING(32),
    targetId: DataTypes.STRING(64),
    meta: DataTypes.JSON,
    ip: DataTypes.STRING(64),
    requestId: DataTypes.STRING(64),
  }, { tableName: 'audit_logs', pk: 'log_id', updatedAt: false });

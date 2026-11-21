const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'RequestErrorLog', {
    requestId: DataTypes.STRING(64),
    method: { type: DataTypes.STRING(10), allowNull: false },
    path: { type: DataTypes.STRING(500), allowNull: false },
    status: { type: DataTypes.INTEGER, allowNull: false },
    errorCode: DataTypes.STRING(64),
    message: DataTypes.TEXT,
    userId: DataTypes.BIGINT.UNSIGNED,
    durationMs: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
    createdAt: { type: DataTypes.DATE, field: 'created_at' },
  }, { tableName: 'request_error_logs', pk: 'error_id', timestamps: false });

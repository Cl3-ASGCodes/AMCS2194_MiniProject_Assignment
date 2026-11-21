const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'RequestMetricMinute', {
    id: { type: DataTypes.DATE, allowNull: false, primaryKey: true, field: 'bucket_start' },
    statusClass: { type: DataTypes.STRING(8), allowNull: false, primaryKey: true },
    requests: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
    errors: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
    durationSumMs: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0 },
    durationMaxMs: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  }, { tableName: 'request_metrics_minute', pk: 'bucket_start', timestamps: false });

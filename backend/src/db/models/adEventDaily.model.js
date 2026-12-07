const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'AdEventDaily', {
    id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, primaryKey: true, field: 'ad_id' },
    eventDay: { type: DataTypes.DATEONLY, allowNull: false, primaryKey: true },
    impressions: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0 },
    clicks: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0 },
  }, { tableName: 'ad_event_daily', pk: 'ad_id', timestamps: false });

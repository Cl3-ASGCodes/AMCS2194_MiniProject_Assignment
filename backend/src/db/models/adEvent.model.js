const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'AdEvent', {
    adId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    eventType: { type: DataTypes.ENUM('impression', 'click'), allowNull: false },
    visitorKey: { type: DataTypes.STRING(64), allowNull: false },
    eventDay: { type: DataTypes.DATEONLY, allowNull: false },
    userId: DataTypes.BIGINT.UNSIGNED,
    requestId: DataTypes.STRING(64),
    createdAt: { type: DataTypes.DATE, field: 'created_at' },
  }, { tableName: 'ad_events', pk: 'event_id', timestamps: false });

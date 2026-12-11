const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'AdPost', {
    adminId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    adTitle: { type: DataTypes.STRING(255), allowNull: false },
    adContent: DataTypes.TEXT,
    mediaUrl: DataTypes.STRING(2048),
    targetAudience: DataTypes.STRING(255),
    frequency: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    status: { type: DataTypes.ENUM('draft', 'active', 'paused', 'ended'), allowNull: false, defaultValue: 'draft' },
    startDate: DataTypes.DATE,
    endDate: DataTypes.DATE,
  }, { tableName: 'ad_posts', pk: 'ad_id', timestamps: false });

const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'Report', {
    reporterId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    reportedUserId: DataTypes.BIGINT.UNSIGNED,
    targetType: { type: DataTypes.ENUM('content', 'artwork', 'feed_post', 'forum_thread', 'user'), allowNull: false },
    targetId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    category: { type: DataTypes.ENUM('inappropriate', 'cyberbullying', 'copyright', 'scam', 'other'), allowNull: false, defaultValue: 'inappropriate' },
    reason: { type: DataTypes.TEXT, allowNull: false },
    reviewedBy: DataTypes.BIGINT.UNSIGNED,
    resolutionNote: DataTypes.TEXT,
    resolvedAt: DataTypes.DATE,
    status: { type: DataTypes.ENUM('open', 'reviewing', 'resolved', 'dismissed'), allowNull: false, defaultValue: 'open' },
  }, { tableName: 'reports', pk: 'report_id' });

const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'Report', {
    reporterId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    reportedUserId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    targetType: {
      type: DataTypes.ENUM('content', 'artwork', 'feed_post', 'forum_thread', 'user'),
      allowNull: false,
    },
    targetId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    category: {
      type: DataTypes.ENUM('inappropriate', 'cyberbullying', 'copyright', 'other'),
      allowNull: false,
      defaultValue: 'inappropriate',
    },
    reason: { type: DataTypes.TEXT, allowNull: false },
    status: {
      type: DataTypes.ENUM('open', 'reviewing', 'resolved', 'dismissed'),
      allowNull: false,
      defaultValue: 'open',
    },
    reviewedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    resolutionNote: DataTypes.TEXT,
    resolvedAt: DataTypes.DATE,
  }, { tableName: 'reports', pk: 'report_id' });

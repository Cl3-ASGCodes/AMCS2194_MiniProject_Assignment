const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'ForumThread', {
    categoryId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    creatorId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    title: { type: DataTypes.STRING(255), allowNull: false },
    threadBody: { type: DataTypes.TEXT('medium'), allowNull: false },
    moderationStatus: { type: DataTypes.ENUM('visible', 'hidden', 'removed'), allowNull: false, defaultValue: 'visible' },
    isPinned: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    isLocked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    moderatedBy: DataTypes.BIGINT.UNSIGNED,
    moderatedAt: DataTypes.DATE,
    moderationReason: DataTypes.STRING(500),
  }, { tableName: 'forum_threads', pk: 'thread_id' });

const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'FeedPost', {
    authorId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    contentId: DataTypes.BIGINT.UNSIGNED,
    artworkId: DataTypes.BIGINT.UNSIGNED,
    requiredTierId: DataTypes.BIGINT.UNSIGNED,
    postContent: DataTypes.TEXT,
    mediaUrl: DataTypes.STRING(2048),
    moderationStatus: { type: DataTypes.ENUM('visible', 'hidden', 'removed'), allowNull: false, defaultValue: 'visible' },
    isPinned: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    isLocked: DataTypes.BOOLEAN,
    moderatedBy: DataTypes.BIGINT.UNSIGNED,
    moderatedAt: DataTypes.DATE,
    moderationReason: DataTypes.STRING(500),
    forumThreadId: DataTypes.BIGINT.UNSIGNED,
    forumCategoryId: DataTypes.BIGINT.UNSIGNED,
  }, { tableName: 'feed_posts', pk: 'post_id' });

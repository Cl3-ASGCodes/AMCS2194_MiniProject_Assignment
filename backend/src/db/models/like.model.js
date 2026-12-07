const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'Like', {
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    targetType: {
      type: DataTypes.ENUM('feed_post', 'artwork', 'content', 'comment', 'forum_thread', 'forum_reply'),
      allowNull: false,
    },
    targetId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  }, { tableName: 'likes', pk: 'like_id', updatedAt: false });

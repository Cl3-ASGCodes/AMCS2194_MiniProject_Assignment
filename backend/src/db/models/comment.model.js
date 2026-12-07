const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'Comment', {
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    targetType: {
      type: DataTypes.ENUM('content', 'chapter', 'artwork', 'feed_post', 'comment', 'forum_thread', 'forum_reply'),
      allowNull: false,
    },
    targetId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    parentId: DataTypes.BIGINT.UNSIGNED,
    body: { type: DataTypes.TEXT, allowNull: false },
  }, { tableName: 'comments', pk: 'comment_id' });

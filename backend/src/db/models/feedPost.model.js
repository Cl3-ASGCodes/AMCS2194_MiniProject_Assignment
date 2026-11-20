const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'FeedPost', {
    authorId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    contentId: DataTypes.BIGINT.UNSIGNED,
    artworkId: DataTypes.BIGINT.UNSIGNED,
    postContent: DataTypes.TEXT,
    mediaUrl: DataTypes.STRING(500),
  }, { tableName: 'feed_posts', pk: 'post_id' });

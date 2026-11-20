const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'FeedSuggestion', {
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    postId: DataTypes.BIGINT.UNSIGNED,
    adId: DataTypes.BIGINT.UNSIGNED,
    relevanceScore: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 0 },
    generatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, { tableName: 'feed_suggestions', pk: 'suggestion_id', timestamps: false });

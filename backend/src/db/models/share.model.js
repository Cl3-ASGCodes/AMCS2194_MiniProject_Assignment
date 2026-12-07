const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'Share', {
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    postId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    comment: DataTypes.STRING(500),
  }, { tableName: 'shares', pk: 'share_id', updatedAt: false });

const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'Follow', {
    followerId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    followingId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  }, { tableName: 'follows', pk: 'follow_id', updatedAt: false });

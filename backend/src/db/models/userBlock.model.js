const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'UserBlock', {
    blockerId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    blockedUserId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  }, {
    tableName: 'user_blocks',
    pk: 'block_id',
  });

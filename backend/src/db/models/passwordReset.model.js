const define = require('../modelBase');
module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'PasswordReset', {
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    tokenHash: { type: DataTypes.CHAR(64), allowNull: false, unique: true },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
    usedAt: DataTypes.DATE,
  }, { tableName: 'password_resets', updatedAt: false });

const define = require('../modelBase');
module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'RefreshToken', {
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    tokenHash: { type: DataTypes.CHAR(64), allowNull: false, unique: true },
    familyId: { type: DataTypes.CHAR(36), allowNull: false },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
    revokedAt: DataTypes.DATE,
    ip: DataTypes.STRING(64),
    userAgent: DataTypes.STRING(255),
  }, { tableName: 'refresh_tokens', updatedAt: false });

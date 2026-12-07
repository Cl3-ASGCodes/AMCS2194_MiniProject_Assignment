const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'DeviceToken', {
    userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    token: { type: DataTypes.STRING(512), allowNull: false, unique: true },
    platform: { type: DataTypes.ENUM('web', 'android', 'ios'), allowNull: false, defaultValue: 'web' },
    lastSeenAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    tableName: 'device_tokens',
    pk: 'device_token_id',
    associate(m) { m.DeviceToken.belongsTo(m.User, { foreignKey: 'userId', as: 'user' }); },
  });

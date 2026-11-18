const define = require('../modelBase');
module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'Notification', {
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    type: { type: DataTypes.STRING(48), allowNull: false },
    payload: DataTypes.JSON,
    readAt: DataTypes.DATE,
  }, { tableName: 'notifications', pk: 'notification_id' });

const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'MessageRequest', {
    requesterId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    recipientId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    status: {
      type: DataTypes.ENUM('pending', 'accepted', 'rejected'),
      allowNull: false,
      defaultValue: 'pending',
    },
  }, {
    tableName: 'message_requests',
    pk: 'request_id',
  });

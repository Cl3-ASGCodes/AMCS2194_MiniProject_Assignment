const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'Tip', {
    fromUserId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    toCreatorId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    currency: { type: DataTypes.CHAR(3), allowNull: false, defaultValue: 'USD' },
    platformFee: { type: DataTypes.DECIMAL(10, 2), allowNull: false, defaultValue: 0 },
    message: DataTypes.STRING(255),
    paymentStatus: { type: DataTypes.ENUM('pending', 'reserved', 'paid', 'failed', 'refunded'), allowNull: false, defaultValue: 'pending' },
    externalGatewayRef: DataTypes.STRING(255),
  }, { tableName: 'tips', pk: 'tip_id', updatedAt: false });

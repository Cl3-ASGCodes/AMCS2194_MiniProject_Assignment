const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'Purchase', {
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    itemId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    paymentStatus: { type: DataTypes.ENUM('pending', 'reserved', 'paid', 'failed', 'refunded'), allowNull: false, defaultValue: 'pending' },
    externalGatewayRef: DataTypes.STRING(255),
    purchasedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    currency: { type: DataTypes.CHAR(3), allowNull: false, defaultValue: 'USD' },
    platformFee: { type: DataTypes.DECIMAL(10, 2), allowNull: false, defaultValue: 0 },
  }, { tableName: 'purchases', pk: 'purchase_id', timestamps: false });

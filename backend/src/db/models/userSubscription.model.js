const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'UserSubscription', {
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    tierId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    status: { type: DataTypes.ENUM('active', 'cancelled', 'expired', 'past_due'), allowNull: false, defaultValue: 'active' },
    startDate: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    endDate: DataTypes.DATE,
    stripeSubscriptionId: DataTypes.STRING(64),
  }, { tableName: 'user_subscriptions', pk: 'subscription_id', timestamps: false });

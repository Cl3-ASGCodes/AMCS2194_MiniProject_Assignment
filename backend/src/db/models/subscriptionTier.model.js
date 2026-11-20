const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'SubscriptionTier', {
    creatorId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    tierName: { type: DataTypes.STRING(100), allowNull: false },
    price: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    benefits: DataTypes.TEXT,
    billingCycle: { type: DataTypes.ENUM('monthly', 'yearly'), allowNull: false, defaultValue: 'monthly' },
    currency: { type: DataTypes.CHAR(3), allowNull: false, defaultValue: 'USD' },
    stripePriceId: DataTypes.STRING(64),
  }, { tableName: 'subscription_tiers', pk: 'tier_id' });

const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'MarketplaceItem', {
    creatorId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    itemName: { type: DataTypes.STRING(255), allowNull: false },
    description: DataTypes.TEXT,
    price: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    itemType: { type: DataTypes.STRING(50), allowNull: false },
    mediaUrl: DataTypes.STRING(2048),
  }, { tableName: 'marketplace_items', pk: 'item_id' });

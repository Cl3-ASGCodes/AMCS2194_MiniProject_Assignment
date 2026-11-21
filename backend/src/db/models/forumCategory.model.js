const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'ForumCategory', {
    categoryName: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    description: DataTypes.TEXT,
    ownerId: DataTypes.BIGINT.UNSIGNED,
  }, { tableName: 'forum_categories', pk: 'category_id', updatedAt: false });

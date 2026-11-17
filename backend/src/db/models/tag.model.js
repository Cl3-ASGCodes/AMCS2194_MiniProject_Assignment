const define = require('../modelBase');
module.exports = (sequelize, DataTypes) => {
  const Tag = define(sequelize, DataTypes, 'Tag', {
    name: { type: DataTypes.STRING(60), allowNull: false },
    slug: { type: DataTypes.STRING(80), allowNull: false },
    type: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'tag' }, // 'tag' | 'category'
  }, { tableName: 'tags', pk: 'tag_id' });
  Tag.associate = (m) => Tag.hasMany(m.Tagging, { foreignKey: 'tagId' });
  return Tag;
};

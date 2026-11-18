const define = require('../modelBase');
module.exports = (sequelize, DataTypes) => {
  const Tagging = define(sequelize, DataTypes, 'Tagging', {
    tagId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    taggableType: { type: DataTypes.STRING(32), allowNull: false }, // 'artwork' | 'content' | 'forum_thread' ...
    taggableId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  }, { tableName: 'taggings', pk: 'tagging_id', updatedAt: false });
  Tagging.associate = (m) => Tagging.belongsTo(m.Tag, { foreignKey: 'tagId' });
  return Tagging;
};

module.exports = (sequelize, DataTypes) => {
  const Content = sequelize.define('Content', {
    id:          { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true, field: 'content_id' },
    creatorId:   { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'creator_id' },
    title:       { type: DataTypes.STRING(255), allowNull: false },
    description: { type: DataTypes.TEXT },
    contentType: { type: DataTypes.ENUM('comic', 'manga', 'novel', 'other'), allowNull: false, defaultValue: 'comic', field: 'content_type' },
    coverImage:  { type: DataTypes.STRING(2048), field: 'cover_image' },
    status:      { type: DataTypes.ENUM('draft', 'published', 'hidden', 'removed'), allowNull: false, defaultValue: 'draft' },
    isMature:    { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'is_mature' },
  }, {
    tableName: 'contents',
    underscored: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  });

  Content.associate = (models) => {
    Content.belongsTo(models.User,    { foreignKey: 'creatorId', as: 'creator' });
    Content.hasMany(models.Chapter,   { foreignKey: 'contentId', as: 'chapters', onDelete: 'CASCADE' });
  };

  return Content;
};
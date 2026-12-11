module.exports = (sequelize, DataTypes) => {
  const Chapter = sequelize.define('Chapter', {
    id:            { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true, field: 'chapter_id' },
    contentId:     { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'content_id' },
    chapterNumber: { type: DataTypes.INTEGER, allowNull: false, field: 'chapter_number' },
    title:         { type: DataTypes.STRING(255) },
    contentBody:   { type: DataTypes.TEXT('medium'), field: 'content_body' },
    mediaUrl:      { type: DataTypes.STRING(2048), field: 'media_url' },
    publishedAt:   { type: DataTypes.DATE, field: 'published_at' },
  }, {
    tableName: 'chapters',
    underscored: true,
    createdAt: 'created_at',
    updatedAt: false,
  });

  Chapter.associate = (models) => {
    Chapter.belongsTo(models.Content,      { foreignKey: 'contentId', as: 'content' });
    Chapter.hasMany(models.ChapterPage,    { foreignKey: 'chapterId', as: 'pages', onDelete: 'CASCADE' });
  };

  return Chapter;
};
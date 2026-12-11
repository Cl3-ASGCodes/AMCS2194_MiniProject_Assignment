module.exports = (sequelize, DataTypes) => {
  const ChapterPage = sequelize.define('ChapterPage', {
    id:         { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true, field: 'page_id' },
    chapterId:  { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'chapter_id' },
    pageNumber: { type: DataTypes.INTEGER, allowNull: false, field: 'page_number' },
    mediaUrl:   { type: DataTypes.STRING(2048), allowNull: false, field: 'media_url' },
    width:      { type: DataTypes.INTEGER, allowNull: true },
    height:     { type: DataTypes.INTEGER, allowNull: true },
  }, {
    tableName: 'chapter_pages',
    underscored: true,
    timestamps: false,
  });

  ChapterPage.associate = (models) => {
    ChapterPage.belongsTo(models.Chapter, { foreignKey: 'chapterId', as: 'chapter' });
  };

  return ChapterPage;
};
const define = require('../modelBase');

module.exports = (sequelize, DataTypes) => {
  const Artwork = define(sequelize, DataTypes, 'Artwork', {
    title: { type: DataTypes.STRING(255), allowNull: false },
    description: DataTypes.TEXT,
    mediaUrl: { type: DataTypes.STRING(500), allowNull: false }, // Holds S3 key, not full URL
    tags: DataTypes.STRING(500), // Comma-separated string
    visibility: {
      type: DataTypes.ENUM('public', 'followers', 'subscribers', 'private'),
      allowNull: false,
      defaultValue: 'public',
    },
  }, {
    tableName: 'artwork_posts',
    pk: 'artwork_id',
    // Note: schema.sql does not have deleted_at, so no paranoid soft deletes
  });

  Artwork.associate = (models) => {
    Artwork.belongsTo(models.User, { foreignKey: 'creatorId', as: 'creator' });
  };

  return Artwork;
};

const define = require('../modelBase');

module.exports = (sequelize, DataTypes) => {
  const Artwork = define(sequelize, DataTypes, 'Artwork', {
    title: { type: DataTypes.STRING(255), allowNull: false },
    description: DataTypes.TEXT,
    mediaUrl: { type: DataTypes.STRING(2048), allowNull: false }, // Holds S3 key, not full URL
    tags: DataTypes.STRING(500), // Comma-separated string
    visibility: {
      type: DataTypes.ENUM('public', 'followers', 'subscribers', 'private'),
      allowNull: false,
      defaultValue: 'public',
    },
    frameWidth: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'frame_width',
    },
    frameHeight: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'frame_height',
    },
    frameSize: {
      type: DataTypes.STRING(50),
      allowNull: true,
      defaultValue: '1920x1080',
      field: 'frame_size',
    },
    dateTaken: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'date_taken',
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

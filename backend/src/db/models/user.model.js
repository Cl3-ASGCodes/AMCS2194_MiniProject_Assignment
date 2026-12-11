const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'User', {
    username: { type: DataTypes.STRING(50), allowNull: false, unique: true },
    email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
    passwordHash: { type: DataTypes.STRING(255), allowNull: false },
    displayName: DataTypes.STRING(100),
    bio: DataTypes.TEXT,
    profileSkin: DataTypes.STRING(100),
    landingPageConfig: DataTypes.JSON,
    avatarUrl: DataTypes.STRING(2048), // holds a storage KEY (see uploads), not a URL
    role: { type: DataTypes.ENUM('user', 'admin'), allowNull: false, defaultValue: 'user' },
    accountStatus: { type: DataTypes.ENUM('pending', 'active', 'suspended', 'banned', 'deleted'), allowNull: false, defaultValue: 'pending' },
    language: { type: DataTypes.STRING(5), allowNull: false, defaultValue: 'en' },
    birthDate: DataTypes.DATEONLY,
    country: DataTypes.CHAR(2),
    tutorialDismissed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    deletedAt: DataTypes.DATE, // when deletion was requested; starts the retention window
    stripeAccountId: DataTypes.STRING(64),
  }, {
    tableName: 'users', pk: 'user_id',
    // The hash never leaves the database unless you ask: User.unscoped().findOne(...) in the auth service.
    defaultScope: { attributes: { exclude: ['passwordHash'] } },
    associate(m) { m.User.hasMany(m.DeviceToken, { foreignKey: 'userId', as: 'deviceTokens' }); },
  });

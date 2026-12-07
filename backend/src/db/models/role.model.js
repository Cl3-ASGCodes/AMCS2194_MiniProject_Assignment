const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'Role', {
    roleName: { type: DataTypes.STRING(48), allowNull: false, unique: true },
  }, { tableName: 'roles', pk: 'role_id', timestamps: false });

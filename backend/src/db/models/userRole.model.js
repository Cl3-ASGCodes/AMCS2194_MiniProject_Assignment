const define = require('../modelBase');

module.exports = (sequelize, DataTypes) => {
  const UserRole = define(sequelize, DataTypes, 'UserRole', {
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    roleId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    scopeType: DataTypes.STRING(32),
    scopeId: DataTypes.BIGINT.UNSIGNED,
    assignedBy: DataTypes.BIGINT.UNSIGNED,
    assignedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    revokedAt: DataTypes.DATE,
    eligibility: DataTypes.JSON,
  }, { tableName: 'user_roles', pk: 'user_role_id', timestamps: false });

  UserRole.associate = ({ User, Role }) => {
    UserRole.belongsTo(User, { foreignKey: 'userId', as: 'User' });
    UserRole.belongsTo(Role, { foreignKey: 'roleId', as: 'Role' });
  };

  return UserRole;
};

const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'ModerationViolation', {
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    reportId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, unique: true },
    violationType: { type: DataTypes.ENUM('inappropriate', 'cyberbullying', 'copyright', 'scam', 'other'), allowNull: false },
    severity: { type: DataTypes.ENUM('low', 'medium', 'high'), allowNull: false, defaultValue: 'medium' },
    actionTaken: { type: DataTypes.ENUM('none', 'warning', 'remove_content', 'suspend', 'ban'), allowNull: false, defaultValue: 'none' },
    confirmedBy: DataTypes.BIGINT.UNSIGNED,
    confirmedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    resolutionNote: DataTypes.TEXT,
  }, { tableName: 'moderation_violations', pk: 'violation_id' });

const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'ModerationLegalCase', {
    caseReference: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    title: DataTypes.STRING(255),
    status: { type: DataTypes.ENUM('draft', 'prepared', 'closed'), allowNull: false, defaultValue: 'prepared' },
    snapshotJson: { type: DataTypes.TEXT('long'), allowNull: false },
    sha256: { type: DataTypes.CHAR(64), allowNull: false },
    createdBy: DataTypes.BIGINT.UNSIGNED,
  }, { tableName: 'moderation_legal_cases', pk: 'case_id' });

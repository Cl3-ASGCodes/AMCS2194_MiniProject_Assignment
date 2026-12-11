const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'ModerationEvidence', {
    reportId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    kind: { type: DataTypes.ENUM('text_snapshot', 'media_reference', 'url', 'document_reference'), allowNull: false, defaultValue: 'text_snapshot' },
    title: DataTypes.STRING(255),
    contentSnapshot: DataTypes.TEXT('long'),
    storageKey: DataTypes.STRING(2048),
    sha256: { type: DataTypes.CHAR(64), allowNull: false },
    capturedBy: DataTypes.BIGINT.UNSIGNED,
    capturedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    legalHold: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    metadata: DataTypes.JSON,
  }, { tableName: 'moderation_evidence', pk: 'evidence_id' });

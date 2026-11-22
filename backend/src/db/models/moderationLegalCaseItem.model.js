const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'ModerationLegalCaseItem', {
    caseId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    reportId: DataTypes.BIGINT.UNSIGNED,
    evidenceId: DataTypes.BIGINT.UNSIGNED,
  }, { tableName: 'moderation_legal_case_items', pk: 'item_id' });

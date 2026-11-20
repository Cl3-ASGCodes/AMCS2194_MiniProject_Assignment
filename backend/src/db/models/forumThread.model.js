const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'ForumThread', {
    categoryId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    creatorId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    title: { type: DataTypes.STRING(255), allowNull: false },
    threadBody: { type: DataTypes.TEXT('medium'), allowNull: false },
  }, { tableName: 'forum_threads', pk: 'thread_id' });

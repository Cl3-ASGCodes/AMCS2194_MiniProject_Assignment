const define = require('../modelBase');

module.exports = (sequelize, DataTypes) =>
  define(sequelize, DataTypes, 'ForumReply', {
    threadId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    parentId: DataTypes.BIGINT.UNSIGNED,
    body: { type: DataTypes.TEXT, allowNull: false },
  }, { tableName: 'forum_replies', pk: 'reply_id' });

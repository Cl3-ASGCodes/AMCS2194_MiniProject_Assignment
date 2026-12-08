'use strict';

const { DataTypes, literal } = require('sequelize');

module.exports = {
  async up({ context: qi }) {
    await qi.createTable('device_tokens', {
      device_token_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, autoIncrement: true, primaryKey: true },
      user_id: {
        type: DataTypes.BIGINT.UNSIGNED, allowNull: false,
        references: { model: 'users', key: 'user_id' }, onUpdate: 'CASCADE', onDelete: 'CASCADE',
      },
      token: { type: DataTypes.STRING(512), allowNull: false, unique: true },
      platform: { type: DataTypes.ENUM('web', 'android', 'ios'), allowNull: false, defaultValue: 'web' },
      last_seen_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP') },
    });
    await qi.addIndex('device_tokens', ['user_id'], { name: 'device_tokens_user_id_idx' });
  },

  async down({ context: qi }) {
    await qi.dropTable('device_tokens');
  },
};

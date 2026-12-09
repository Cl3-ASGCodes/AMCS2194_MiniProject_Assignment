'use strict';

const { DataTypes, literal } = require('sequelize');

const userRef = () => ({
  type: DataTypes.BIGINT.UNSIGNED,
  allowNull: false,
  references: { model: 'users', key: 'user_id' },
  onUpdate: 'CASCADE',
  onDelete: 'CASCADE',
});

module.exports = {
  async up({ context: qi }) {
    const tables = await qi.showAllTables();

    if (!tables.includes('user_blocks')) {
      await qi.createTable('user_blocks', {
        block_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, autoIncrement: true, primaryKey: true },
        blocker_id: userRef(),
        blocked_user_id: userRef(),
        created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') },
        updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP') },
      });
      await qi.addIndex('user_blocks', ['blocker_id', 'blocked_user_id'], {
        unique: true,
        name: 'uq_user_block',
      });
      await qi.addIndex('user_blocks', ['blocked_user_id'], { name: 'idx_user_blocks_blocked' });
    }

    if (!tables.includes('message_requests')) {
      await qi.createTable('message_requests', {
        request_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, autoIncrement: true, primaryKey: true },
        requester_id: userRef(),
        recipient_id: userRef(),
        status: { type: DataTypes.ENUM('pending', 'accepted', 'rejected'), allowNull: false, defaultValue: 'pending' },
        created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP') },
        updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP') },
      });
      await qi.addIndex('message_requests', ['requester_id', 'recipient_id'], {
        unique: true,
        name: 'uq_message_request_pair',
      });
      await qi.addIndex('message_requests', ['recipient_id', 'status'], { name: 'idx_message_requests_inbox' });
    }
  },

  async down({ context: qi }) {
    const tables = await qi.showAllTables();
    if (tables.includes('message_requests')) await qi.dropTable('message_requests');
    if (tables.includes('user_blocks')) await qi.dropTable('user_blocks');
  },
};

module.exports = {
  up: async ({ context: qi }) => qi.sequelize.query(`
    ALTER TABLE forum_replies
      ADD COLUMN parent_id BIGINT UNSIGNED NULL AFTER user_id,
      ADD KEY idx_replies_parent (parent_id),
      ADD CONSTRAINT fk_replies_parent FOREIGN KEY (parent_id) REFERENCES forum_replies(reply_id) ON DELETE CASCADE
  `),
  down: async ({ context: qi }) => qi.sequelize.query(`
    ALTER TABLE forum_replies
      DROP FOREIGN KEY fk_replies_parent,
      DROP KEY idx_replies_parent,
      DROP COLUMN parent_id
  `),
};

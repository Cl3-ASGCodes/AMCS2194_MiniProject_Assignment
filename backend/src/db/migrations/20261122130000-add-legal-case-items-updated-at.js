module.exports = {
  up: async ({ context: qi }) => qi.sequelize.query(`
    ALTER TABLE moderation_legal_case_items
      ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at
  `),
  down: async ({ context: qi }) => qi.sequelize.query(`
    ALTER TABLE moderation_legal_case_items DROP COLUMN updated_at
  `),
};

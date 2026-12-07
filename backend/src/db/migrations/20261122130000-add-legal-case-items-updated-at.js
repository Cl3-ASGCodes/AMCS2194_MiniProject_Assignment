const hasUpdatedAt = async (qi) => {
  const [columns] = await qi.sequelize.query("SHOW COLUMNS FROM moderation_legal_case_items LIKE 'updated_at'");
  return columns.length > 0;
};

module.exports = {
  up: async ({ context: qi }) => {
    if (await hasUpdatedAt(qi)) return;
    await qi.sequelize.query(`
      ALTER TABLE moderation_legal_case_items
        ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at
    `);
  },
  down: async ({ context: qi }) => {
    if (!(await hasUpdatedAt(qi))) return;
    await qi.sequelize.query('ALTER TABLE moderation_legal_case_items DROP COLUMN updated_at');
  },
};

// Baseline = the class-diagram schema (schema.sql). Keep that file at db/migrations/sql/base-schema.sql.
// If the tables were already imported by hand (users exists) this is a no-op, so it is safe either way.
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, 'sql', 'base-schema.sql');
const TABLES = [
  'feed_suggestions', 'personal_messages', 'reports', 'forum_threads', 'forum_categories', 'feed_posts', 'ad_posts',
  'purchases', 'marketplace_items', 'user_subscriptions', 'subscription_tiers', 'artwork_posts', 'chapters', 'contents',
  'email_verifications', 'refresh_tokens', 'users',
];

module.exports = {
  up: async ({ context: qi }) => {
    if ((await qi.showAllTables()).includes('users')) return;
    if (!fs.existsSync(FILE)) throw new Error(`Copy schema.sql to ${FILE}, then run the migration again.`);
    const statements = fs.readFileSync(FILE, 'utf8')
      .split(/;[ \t]*\r?\n/)
      .map((chunk) => chunk.split(/\r?\n/).filter((l) => !l.trim().startsWith('--')).join('\n').trim())
      .filter((s) => s && !/^SET\s/i.test(s));
    for (const sql of statements) await qi.sequelize.query(sql); // tables are listed in dependency order
  },
  down: async ({ context: qi }) => {
    for (const t of TABLES) await qi.dropTable(t);
  },
};

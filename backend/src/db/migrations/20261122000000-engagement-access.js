const tolerant = async (qi, sql) => {
  try { await qi.sequelize.query(sql); }
  catch (e) { if (!/Duplicate|already exists/i.test(e.message)) throw e; }
};

module.exports = {
  up: async ({ context: qi }) => {
    const feedPosts = await qi.describeTable('feed_posts');
    if (!feedPosts.required_tier_id) {
      await qi.sequelize.query('ALTER TABLE feed_posts ADD COLUMN required_tier_id BIGINT UNSIGNED NULL AFTER artwork_id');
    }
    await tolerant(qi, 'ALTER TABLE feed_posts ADD CONSTRAINT fk_feed_posts_required_tier FOREIGN KEY (required_tier_id) REFERENCES subscription_tiers(tier_id) ON DELETE SET NULL');
    await tolerant(qi, 'ALTER TABLE feed_posts ADD INDEX idx_feed_posts_required_tier (required_tier_id)');
    await qi.sequelize.query("ALTER TABLE comments MODIFY target_type ENUM('content','chapter','artwork','feed_post','comment','forum_thread','forum_reply') NOT NULL");
    await qi.sequelize.query("ALTER TABLE likes MODIFY target_type ENUM('feed_post','artwork','content','comment','forum_thread','forum_reply') NOT NULL");
  },
  down: async ({ context: qi }) => {
    await tolerant(qi, 'ALTER TABLE feed_posts DROP FOREIGN KEY fk_feed_posts_required_tier');
    await tolerant(qi, 'ALTER TABLE feed_posts DROP INDEX idx_feed_posts_required_tier');
    const feedPosts = await qi.describeTable('feed_posts');
    if (feedPosts.required_tier_id) await qi.sequelize.query('ALTER TABLE feed_posts DROP COLUMN required_tier_id');
  },
};

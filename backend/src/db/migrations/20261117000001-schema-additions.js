// Additions on top of the class-diagram schema: fields the requirements need, the shared-module tables,
// and the tables the ERD was missing. Safe to re-run: every step checks before it changes anything.
const { addFulltext } = require('../search');

const T = ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
const PAY = "ENUM('pending','reserved','paid','failed','refunded') NOT NULL DEFAULT 'pending'";

const NEW_TABLES = {
  password_resets: `CREATE TABLE IF NOT EXISTS password_resets (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, user_id BIGINT UNSIGNED NOT NULL, token_hash CHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL, used_at DATETIME NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id), UNIQUE KEY uq_password_reset_hash (token_hash), KEY idx_password_reset_user (user_id),
    CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE)${T}`,

  audit_logs: `CREATE TABLE IF NOT EXISTS audit_logs (
    log_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, actor_id BIGINT UNSIGNED NULL, action VARCHAR(64) NOT NULL,
    target_type VARCHAR(32) NULL, target_id VARCHAR(64) NULL, meta JSON NULL, ip VARCHAR(64) NULL,
    request_id VARCHAR(64) NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (log_id), KEY idx_audit_actor (actor_id, created_at), KEY idx_audit_target (target_type, target_id),
    KEY idx_audit_action (action, created_at),
    CONSTRAINT fk_audit_actor FOREIGN KEY (actor_id) REFERENCES users(user_id) ON DELETE SET NULL)${T}`,

  notifications: `CREATE TABLE IF NOT EXISTS notifications (
    notification_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, user_id BIGINT UNSIGNED NOT NULL, type VARCHAR(48) NOT NULL,
    payload JSON NULL, read_at DATETIME NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (notification_id), KEY idx_notif_user (user_id, read_at, created_at),
    CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE)${T}`,

  tags: `CREATE TABLE IF NOT EXISTS tags (
    tag_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, name VARCHAR(60) NOT NULL, slug VARCHAR(80) NOT NULL,
    type VARCHAR(16) NOT NULL DEFAULT 'tag', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (tag_id), UNIQUE KEY uq_tags_type_slug (type, slug))${T}`,

  taggings: `CREATE TABLE IF NOT EXISTS taggings (
    tagging_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, tag_id BIGINT UNSIGNED NOT NULL,
    taggable_type VARCHAR(32) NOT NULL, taggable_id BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (tagging_id), UNIQUE KEY uq_taggings (tag_id, taggable_type, taggable_id),
    KEY idx_taggings_target (taggable_type, taggable_id),
    CONSTRAINT fk_taggings_tag FOREIGN KEY (tag_id) REFERENCES tags(tag_id) ON DELETE CASCADE)${T}`,

  chapter_pages: `CREATE TABLE IF NOT EXISTS chapter_pages (
    page_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, chapter_id BIGINT UNSIGNED NOT NULL, page_number INT NOT NULL,
    media_url VARCHAR(500) NOT NULL, width INT NULL, height INT NULL,
    PRIMARY KEY (page_id), UNIQUE KEY uq_chapter_page (chapter_id, page_number),
    CONSTRAINT fk_pages_chapter FOREIGN KEY (chapter_id) REFERENCES chapters(chapter_id) ON DELETE CASCADE)${T}`,

  tips: `CREATE TABLE IF NOT EXISTS tips (
    tip_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, from_user_id BIGINT UNSIGNED NOT NULL, to_creator_id BIGINT UNSIGNED NOT NULL,
    amount DECIMAL(10,2) NOT NULL, currency CHAR(3) NOT NULL DEFAULT 'USD', platform_fee DECIMAL(10,2) NOT NULL DEFAULT 0,
    message VARCHAR(255) NULL, payment_status ${PAY}, external_gateway_ref VARCHAR(255) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (tip_id), KEY idx_tips_from (from_user_id), KEY idx_tips_to (to_creator_id), KEY idx_tips_gateway (external_gateway_ref),
    CONSTRAINT fk_tips_from FOREIGN KEY (from_user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
    CONSTRAINT fk_tips_to FOREIGN KEY (to_creator_id) REFERENCES users(user_id) ON DELETE RESTRICT)${T}`,

  commissions: `CREATE TABLE IF NOT EXISTS commissions (
    commission_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, client_id BIGINT UNSIGNED NOT NULL, creator_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(255) NOT NULL, description TEXT NULL, price DECIMAL(10,2) NOT NULL, currency CHAR(3) NOT NULL DEFAULT 'USD',
    platform_fee DECIMAL(10,2) NOT NULL DEFAULT 0,
    status ENUM('requested','accepted','in_progress','delivered','completed','cancelled','rejected') NOT NULL DEFAULT 'requested',
    payment_status ${PAY}, external_gateway_ref VARCHAR(255) NULL, delivery_url VARCHAR(500) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (commission_id), KEY idx_comm_client (client_id), KEY idx_comm_creator (creator_id, status),
    CONSTRAINT fk_comm_client FOREIGN KEY (client_id) REFERENCES users(user_id) ON DELETE RESTRICT,
    CONSTRAINT fk_comm_creator FOREIGN KEY (creator_id) REFERENCES users(user_id) ON DELETE RESTRICT)${T}`,

  comments: `CREATE TABLE IF NOT EXISTS comments (
    comment_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, user_id BIGINT UNSIGNED NOT NULL,
    target_type ENUM('feed_post','artwork','content','chapter') NOT NULL, target_id BIGINT UNSIGNED NOT NULL,
    parent_id BIGINT UNSIGNED NULL, body TEXT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (comment_id), KEY idx_comments_target (target_type, target_id, created_at), KEY idx_comments_user (user_id),
    CONSTRAINT fk_comments_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    CONSTRAINT fk_comments_parent FOREIGN KEY (parent_id) REFERENCES comments(comment_id) ON DELETE CASCADE)${T}`,

  forum_replies: `CREATE TABLE IF NOT EXISTS forum_replies (
    reply_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, thread_id BIGINT UNSIGNED NOT NULL, user_id BIGINT UNSIGNED NOT NULL,
    body MEDIUMTEXT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (reply_id), KEY idx_replies_thread (thread_id, created_at), KEY idx_replies_user (user_id),
    CONSTRAINT fk_replies_thread FOREIGN KEY (thread_id) REFERENCES forum_threads(thread_id) ON DELETE CASCADE,
    CONSTRAINT fk_replies_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE)${T}`,

  likes: `CREATE TABLE IF NOT EXISTS likes (
    like_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, user_id BIGINT UNSIGNED NOT NULL,
    target_type ENUM('feed_post','artwork','content','comment','forum_thread','forum_reply') NOT NULL, target_id BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (like_id), UNIQUE KEY uq_like (user_id, target_type, target_id), KEY idx_likes_target (target_type, target_id),
    CONSTRAINT fk_likes_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE)${T}`,

  follows: `CREATE TABLE IF NOT EXISTS follows (
    follow_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, follower_id BIGINT UNSIGNED NOT NULL, following_id BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (follow_id), UNIQUE KEY uq_follow (follower_id, following_id), KEY idx_follow_following (following_id),
    CONSTRAINT fk_follow_follower FOREIGN KEY (follower_id) REFERENCES users(user_id) ON DELETE CASCADE,
    CONSTRAINT fk_follow_following FOREIGN KEY (following_id) REFERENCES users(user_id) ON DELETE CASCADE)${T}`,

  shares: `CREATE TABLE IF NOT EXISTS shares (
    share_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, user_id BIGINT UNSIGNED NOT NULL, post_id BIGINT UNSIGNED NOT NULL,
    comment VARCHAR(500) NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (share_id), KEY idx_shares_post (post_id), KEY idx_shares_user (user_id),
    CONSTRAINT fk_shares_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    CONSTRAINT fk_shares_post FOREIGN KEY (post_id) REFERENCES feed_posts(post_id) ON DELETE CASCADE)${T}`,
};

const COLUMNS = {
  users: {
    language: "VARCHAR(5) NOT NULL DEFAULT 'en'", birth_date: 'DATE NULL', country: 'CHAR(2) NULL',
    tutorial_dismissed: 'TINYINT(1) NOT NULL DEFAULT 0', deleted_at: 'DATETIME NULL',
    avatar_url: 'VARCHAR(500) NULL', stripe_account_id: 'VARCHAR(64) NULL',
  },
  refresh_tokens: { family_id: "CHAR(36) NOT NULL DEFAULT ''", ip: 'VARCHAR(64) NULL', user_agent: 'VARCHAR(255) NULL' },
  subscription_tiers: { currency: "CHAR(3) NOT NULL DEFAULT 'USD'", stripe_price_id: 'VARCHAR(64) NULL' },
  user_subscriptions: { stripe_subscription_id: 'VARCHAR(64) NULL' },
  purchases: { currency: "CHAR(3) NOT NULL DEFAULT 'USD'", platform_fee: 'DECIMAL(10,2) NOT NULL DEFAULT 0' },
  reports: {
    category: "ENUM('inappropriate','cyberbullying','copyright','other') NOT NULL DEFAULT 'inappropriate'",
    reviewed_by: 'BIGINT UNSIGNED NULL', resolution_note: 'TEXT NULL', resolved_at: 'DATETIME NULL',
  },
  contents: { tier_id: 'BIGINT UNSIGNED NULL', is_mature: 'TINYINT(1) NOT NULL DEFAULT 0' },
  artwork_posts: { is_mature: 'TINYINT(1) NOT NULL DEFAULT 0' },
};

// [table, constraint, ddl]: foreign keys for the columns added above
const FKS = [
  ['reports', 'fk_reports_reviewer', 'FOREIGN KEY (reviewed_by) REFERENCES users(user_id) ON DELETE SET NULL'],
  ['contents', 'fk_contents_tier', 'FOREIGN KEY (tier_id) REFERENCES subscription_tiers(tier_id) ON DELETE SET NULL'],
];
const INDEXES = [['refresh_tokens', 'idx_refresh_family', '(family_id)'], ['user_subscriptions', 'idx_usersub_stripe', '(stripe_subscription_id)']];
const FULLTEXT = [['contents', ['title', 'description']], ['artwork_posts', ['title', 'description']], ['forum_threads', ['title', 'thread_body']]];

// Run a statement that may legitimately already be applied (duplicate key / constraint name).
const tolerant = async (qi, sql) => {
  try { await qi.sequelize.query(sql); } catch (e) { if (!/Duplicate|already exists/i.test(e.message)) throw e; }
};

module.exports = {
  up: async ({ context: qi }) => {
    for (const [table, defs] of Object.entries(COLUMNS)) {
      const existing = await qi.describeTable(table);
      for (const [name, def] of Object.entries(defs)) {
        if (!existing[name]) await qi.sequelize.query(`ALTER TABLE ${table} ADD COLUMN ${name} ${def}`);
      }
    }
    for (const [table, name, ddl] of FKS) await tolerant(qi, `ALTER TABLE ${table} ADD CONSTRAINT ${name} ${ddl}`);
    for (const [table, name, cols] of INDEXES) await tolerant(qi, `ALTER TABLE ${table} ADD INDEX ${name} ${cols}`);
    // Creation order matters: forum_replies/shares/chapter_pages depend on base tables, taggings on tags.
    for (const sql of Object.values(NEW_TABLES)) await qi.sequelize.query(sql);
    for (const [table, cols] of FULLTEXT) {
      try { await addFulltext(qi, table, cols); } catch (e) { if (!/Duplicate/i.test(e.message)) throw e; } // needs MySQL (ngram parser)
    }
  },
  // Column additions are forward-only (dropping them could destroy data); this removes the new tables.
  down: async ({ context: qi }) => {
    for (const t of Object.keys(NEW_TABLES).reverse()) await qi.dropTable(t);
  },
};

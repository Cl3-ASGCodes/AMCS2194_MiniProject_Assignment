-- ACG platform schema (generated from class diagram)
-- Import: docker exec -i <mysql-container> mysql -u<user> -p<pass> <database> < schema.sql

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ---------- Users & auth ----------
CREATE TABLE IF NOT EXISTS users (
  user_id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username            VARCHAR(50)  NOT NULL,
  email               VARCHAR(255) NOT NULL,
  password_hash       VARCHAR(255) NOT NULL,
  display_name        VARCHAR(100) NULL,
  bio                 TEXT NULL,
  profile_skin        VARCHAR(100) NULL,
  landing_page_config JSON NULL,
  role                ENUM('user','creator','moderator','admin') NOT NULL DEFAULT 'user',
  account_status      ENUM('pending','active','suspended','banned','deleted') NOT NULL DEFAULT 'pending',
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64) NOT NULL,
  expires_at  DATETIME NOT NULL,
  revoked_at  DATETIME NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_refresh_token_hash (token_hash),
  KEY idx_refresh_user (user_id),
  CONSTRAINT fk_refresh_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS email_verifications (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64) NOT NULL,
  expires_at  DATETIME NOT NULL,
  used_at     DATETIME NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_email_verif_hash (token_hash),
  KEY idx_email_verif_user (user_id),
  CONSTRAINT fk_email_verif_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Content (series / novels) & chapters ----------
CREATE TABLE IF NOT EXISTS contents (
  content_id    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  creator_id    BIGINT UNSIGNED NOT NULL,
  title         VARCHAR(255) NOT NULL,
  description   TEXT NULL,
  content_type  ENUM('comic','manga','novel','other') NOT NULL DEFAULT 'comic',
  cover_image   VARCHAR(2048) NULL,
  status        ENUM('draft','published','hidden','removed') NOT NULL DEFAULT 'draft',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (content_id),
  KEY idx_contents_creator (creator_id),
  CONSTRAINT fk_contents_creator FOREIGN KEY (creator_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chapters (
  chapter_id      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  content_id      BIGINT UNSIGNED NOT NULL,
  chapter_number  INT NOT NULL,
  title           VARCHAR(255) NULL,
  content_body    MEDIUMTEXT NULL,
  media_url       VARCHAR(2048) NULL,
  published_at    DATETIME NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (chapter_id),
  UNIQUE KEY uq_chapter_number (content_id, chapter_number),
  CONSTRAINT fk_chapters_content FOREIGN KEY (content_id) REFERENCES contents(content_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Artwork ----------
CREATE TABLE IF NOT EXISTS artwork_posts (
  artwork_id   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  creator_id   BIGINT UNSIGNED NOT NULL,
  title        VARCHAR(255) NOT NULL,
  description  TEXT NULL,
  media_url    VARCHAR(2048) NOT NULL,
  tags         VARCHAR(500) NULL,
  visibility   ENUM('public','followers','subscribers','private') NOT NULL DEFAULT 'public',
  frame_width  INT NULL,
  frame_height INT NULL,
  frame_size   VARCHAR(50) NULL DEFAULT '1920x1080',
  date_taken   DATETIME NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (artwork_id),
  KEY idx_artwork_creator (creator_id),
  CONSTRAINT fk_artwork_creator FOREIGN KEY (creator_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Subscriptions ----------
CREATE TABLE IF NOT EXISTS subscription_tiers (
  tier_id        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  creator_id     BIGINT UNSIGNED NOT NULL,
  tier_name      VARCHAR(100) NOT NULL,
  price          DECIMAL(10,2) NOT NULL,
  benefits       TEXT NULL,
  billing_cycle  ENUM('monthly','yearly') NOT NULL DEFAULT 'monthly',
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (tier_id),
  KEY idx_tiers_creator (creator_id),
  CONSTRAINT fk_tiers_creator FOREIGN KEY (creator_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_subscriptions (
  subscription_id  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id          BIGINT UNSIGNED NOT NULL,
  tier_id          BIGINT UNSIGNED NOT NULL,
  status           ENUM('active','cancelled','expired','past_due') NOT NULL DEFAULT 'active',
  start_date       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  end_date         DATETIME NULL,
  PRIMARY KEY (subscription_id),
  KEY idx_usersub_user (user_id),
  KEY idx_usersub_tier (tier_id),
  CONSTRAINT fk_usersub_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_usersub_tier FOREIGN KEY (tier_id) REFERENCES subscription_tiers(tier_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Marketplace & purchases ----------
CREATE TABLE IF NOT EXISTS marketplace_items (
  item_id      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  creator_id   BIGINT UNSIGNED NOT NULL,
  item_name    VARCHAR(255) NOT NULL,
  description  TEXT NULL,
  price        DECIMAL(10,2) NOT NULL,
  item_type    VARCHAR(50) NOT NULL,
  media_url    VARCHAR(2048) NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (item_id),
  KEY idx_items_creator (creator_id),
  CONSTRAINT fk_items_creator FOREIGN KEY (creator_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchases (
  purchase_id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id               BIGINT UNSIGNED NOT NULL,
  item_id               BIGINT UNSIGNED NOT NULL,
  amount                DECIMAL(10,2) NOT NULL,
  payment_status        ENUM('pending','reserved','paid','failed','refunded') NOT NULL DEFAULT 'pending',
  external_gateway_ref  VARCHAR(255) NULL,
  purchased_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (purchase_id),
  KEY idx_purchases_user (user_id),
  KEY idx_purchases_item (item_id),
  KEY idx_purchases_gateway (external_gateway_ref),
  CONSTRAINT fk_purchases_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_purchases_item FOREIGN KEY (item_id) REFERENCES marketplace_items(item_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Ads ----------
CREATE TABLE IF NOT EXISTS ad_posts (
  ad_id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_id         BIGINT UNSIGNED NOT NULL,
  ad_title         VARCHAR(255) NOT NULL,
  ad_content       TEXT NULL,
  media_url        VARCHAR(2048) NULL,
  target_audience  VARCHAR(255) NULL,
  frequency        INT NOT NULL DEFAULT 1,
  status           ENUM('draft','active','paused','ended') NOT NULL DEFAULT 'draft',
  start_date       DATETIME NULL,
  end_date         DATETIME NULL,
  PRIMARY KEY (ad_id),
  KEY idx_ads_admin (admin_id),
  CONSTRAINT fk_ads_admin FOREIGN KEY (admin_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Feed ----------
CREATE TABLE IF NOT EXISTS feed_posts (
  post_id       BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  author_id     BIGINT UNSIGNED NOT NULL,
  content_id    BIGINT UNSIGNED NULL,
  artwork_id    BIGINT UNSIGNED NULL,
  post_content  TEXT NULL,
  media_url     VARCHAR(2048) NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (post_id),
  KEY idx_feed_author (author_id),
  KEY idx_feed_content (content_id),
  KEY idx_feed_artwork (artwork_id),
  CONSTRAINT fk_feed_author  FOREIGN KEY (author_id)  REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_feed_content FOREIGN KEY (content_id) REFERENCES contents(content_id) ON DELETE SET NULL,
  CONSTRAINT fk_feed_artwork FOREIGN KEY (artwork_id) REFERENCES artwork_posts(artwork_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS feed_suggestions (
  suggestion_id    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id          BIGINT UNSIGNED NOT NULL,
  post_id          BIGINT UNSIGNED NULL,
  ad_id            BIGINT UNSIGNED NULL,
  relevance_score  FLOAT NOT NULL DEFAULT 0,
  generated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (suggestion_id),
  KEY idx_sugg_user_score (user_id, relevance_score),
  KEY idx_sugg_post (post_id),
  KEY idx_sugg_ad (ad_id),
  CONSTRAINT fk_sugg_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_sugg_post FOREIGN KEY (post_id) REFERENCES feed_posts(post_id) ON DELETE CASCADE,
  CONSTRAINT fk_sugg_ad   FOREIGN KEY (ad_id)   REFERENCES ad_posts(ad_id) ON DELETE CASCADE,
  CONSTRAINT chk_sugg_target CHECK (post_id IS NOT NULL OR ad_id IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Personal messaging ----------
CREATE TABLE IF NOT EXISTS personal_messages (
  message_id    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  sender_id     BIGINT UNSIGNED NOT NULL,
  receiver_id   BIGINT UNSIGNED NOT NULL,
  message_body  TEXT NOT NULL,
  sent_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (message_id),
  KEY idx_msg_pair (sender_id, receiver_id, sent_at),
  KEY idx_msg_receiver (receiver_id),
  CONSTRAINT fk_msg_sender   FOREIGN KEY (sender_id)   REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_msg_receiver FOREIGN KEY (receiver_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_blocks (
  block_id        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  blocker_id      BIGINT UNSIGNED NOT NULL,
  blocked_user_id BIGINT UNSIGNED NOT NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (block_id),
  UNIQUE KEY uq_user_block (blocker_id, blocked_user_id),
  KEY idx_user_blocks_blocked (blocked_user_id),
  CONSTRAINT fk_user_blocks_blocker FOREIGN KEY (blocker_id)      REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_user_blocks_blocked FOREIGN KEY (blocked_user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS message_requests (
  request_id   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  requester_id BIGINT UNSIGNED NOT NULL,
  recipient_id BIGINT UNSIGNED NOT NULL,
  status       ENUM('pending','accepted','rejected') NOT NULL DEFAULT 'pending',
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (request_id),
  UNIQUE KEY uq_message_request_pair (requester_id, recipient_id),
  KEY idx_message_requests_inbox (recipient_id, status),
  CONSTRAINT fk_message_requests_requester FOREIGN KEY (requester_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_message_requests_recipient FOREIGN KEY (recipient_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Forum ----------
CREATE TABLE IF NOT EXISTS forum_categories (
  category_id    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_name  VARCHAR(100) NOT NULL,
  description    TEXT NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (category_id),
  UNIQUE KEY uq_forum_category_name (category_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS forum_threads (
  thread_id    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_id  BIGINT UNSIGNED NOT NULL,
  creator_id   BIGINT UNSIGNED NOT NULL,
  title        VARCHAR(255) NOT NULL,
  thread_body  MEDIUMTEXT NOT NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (thread_id),
  KEY idx_threads_category (category_id),
  KEY idx_threads_creator (creator_id),
  CONSTRAINT fk_threads_category FOREIGN KEY (category_id) REFERENCES forum_categories(category_id) ON DELETE CASCADE,
  CONSTRAINT fk_threads_creator  FOREIGN KEY (creator_id)  REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Reports (polymorphic target: target_type + target_id, no FK) ----------
CREATE TABLE IF NOT EXISTS reports (
  report_id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reporter_id       BIGINT UNSIGNED NOT NULL,
  reported_user_id  BIGINT UNSIGNED NULL,
  target_type       ENUM('content','artwork','feed_post','forum_thread','user') NOT NULL,
  target_id         BIGINT UNSIGNED NOT NULL,
  reason            TEXT NOT NULL,
  status            ENUM('open','reviewing','resolved','dismissed') NOT NULL DEFAULT 'open',
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (report_id),
  KEY idx_reports_target (target_type, target_id),
  KEY idx_reports_status (status),
  KEY idx_reports_reporter (reporter_id),
  KEY idx_reports_reported_user (reported_user_id),
  CONSTRAINT fk_reports_reporter      FOREIGN KEY (reporter_id)      REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_reports_reported_user FOREIGN KEY (reported_user_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

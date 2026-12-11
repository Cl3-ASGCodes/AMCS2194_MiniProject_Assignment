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
  avatar_url          VARCHAR(2048) NULL COMMENT 'storage key',
  landing_page_config JSON NULL,
  role                ENUM('user','admin') NOT NULL DEFAULT 'user',
  account_status      ENUM('pending','active','suspended','banned','deleted') NOT NULL DEFAULT 'pending',
  language            VARCHAR(10) NOT NULL DEFAULT 'en',
  birth_date          DATE NULL COMMENT 'age gate',
  country             CHAR(2) NULL COMMENT 'ISO alpha-2, retention + age rules',
  tutorial_dismissed  TINYINT(1) NOT NULL DEFAULT 0,
  stripe_account_id   VARCHAR(255) NULL,
  deleted_at          DATETIME NULL COMMENT 'starts retention window',
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS roles (
  role_id    TINYINT UNSIGNED NOT NULL AUTO_INCREMENT,
  role_name  VARCHAR(48) NOT NULL,
  PRIMARY KEY (role_id),
  UNIQUE KEY uq_roles_name (role_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_roles (
  user_role_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      BIGINT UNSIGNED NOT NULL,
  role_id      TINYINT UNSIGNED NOT NULL,
  scope_type   VARCHAR(32) NULL,
  scope_id     BIGINT UNSIGNED NULL,
  assigned_by  BIGINT UNSIGNED NULL,
  assigned_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at   DATETIME NULL,
  eligibility  JSON NULL,
  PRIMARY KEY (user_role_id),
  KEY idx_user_roles_user (user_id, revoked_at),
  KEY idx_user_roles_role (role_id, revoked_at),
  KEY idx_user_roles_scope (scope_type, scope_id, role_id),
  UNIQUE KEY uq_user_roles_assignment (user_id, role_id, scope_type, scope_id, revoked_at),
  CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_user_roles_role FOREIGN KEY (role_id) REFERENCES roles(role_id),
  CONSTRAINT fk_user_roles_assigned_by FOREIGN KEY (assigned_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64) NOT NULL,
  family_id   CHAR(36) NOT NULL COMMENT 'theft detection',
  ip          VARCHAR(45) NULL,
  user_agent  VARCHAR(500) NULL,
  expires_at  DATETIME NOT NULL,
  revoked_at  DATETIME NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_refresh_token_hash (token_hash),
  KEY idx_refresh_user (user_id),
  KEY idx_refresh_family (family_id),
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
  cover_image   VARCHAR(2048) NULL COMMENT 'storage key',
  tier_id       BIGINT UNSIGNED NULL COMMENT 'NULL = free, else min tier',
  is_mature     TINYINT(1) NOT NULL DEFAULT 0,
  status        ENUM('draft','published','hidden','removed') NOT NULL DEFAULT 'draft',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (content_id),
  KEY idx_contents_creator (creator_id),
  KEY idx_contents_tier (tier_id),
  CONSTRAINT fk_contents_creator FOREIGN KEY (creator_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_contents_tier FOREIGN KEY (tier_id) REFERENCES subscription_tiers(tier_id) ON DELETE SET NULL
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
  is_mature    TINYINT(1) NOT NULL DEFAULT 0,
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
  currency       CHAR(3) NOT NULL DEFAULT 'USD',
  stripe_price_id VARCHAR(255) NULL,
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
  stripe_subscription_id VARCHAR(255) NULL,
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
  currency              CHAR(3) NOT NULL DEFAULT 'USD',
  platform_fee          DECIMAL(10,2) NOT NULL DEFAULT 0.00,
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
  required_tier_id BIGINT UNSIGNED NULL,
  post_content  TEXT NULL,
  media_url     VARCHAR(2048) NULL,
  moderation_status ENUM('visible','hidden','removed') NOT NULL DEFAULT 'visible',
  is_pinned     TINYINT(1) NOT NULL DEFAULT 0,
  is_locked     TINYINT(1) NOT NULL DEFAULT 0,
  moderated_by  BIGINT UNSIGNED NULL,
  moderated_at  DATETIME NULL,
  moderation_reason VARCHAR(500) NULL,
  forum_thread_id BIGINT UNSIGNED NULL,
  forum_category_id BIGINT UNSIGNED NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (post_id),
  KEY idx_feed_author (author_id),
  KEY idx_feed_content (content_id),
  KEY idx_feed_artwork (artwork_id),
  KEY idx_feed_posts_required_tier (required_tier_id),
  KEY idx_feed_posts_moderation (moderation_status, is_pinned),
  KEY idx_feed_posts_forum (forum_category_id, forum_thread_id),
  CONSTRAINT fk_feed_author  FOREIGN KEY (author_id)  REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_feed_content FOREIGN KEY (content_id) REFERENCES contents(content_id) ON DELETE SET NULL,
  CONSTRAINT fk_feed_artwork FOREIGN KEY (artwork_id) REFERENCES artwork_posts(artwork_id) ON DELETE SET NULL,
  CONSTRAINT fk_feed_posts_required_tier FOREIGN KEY (required_tier_id) REFERENCES subscription_tiers(tier_id) ON DELETE SET NULL,
  CONSTRAINT fk_feed_posts_moderated_by FOREIGN KEY (moderated_by) REFERENCES users(user_id) ON DELETE SET NULL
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
  owner_id       BIGINT UNSIGNED NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (category_id),
  UNIQUE KEY uq_forum_category_name (category_name),
  KEY idx_forum_categories_owner (owner_id),
  CONSTRAINT fk_forum_categories_owner FOREIGN KEY (owner_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS forum_threads (
  thread_id    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_id  BIGINT UNSIGNED NOT NULL,
  creator_id   BIGINT UNSIGNED NOT NULL,
  title        VARCHAR(255) NOT NULL,
  thread_body  MEDIUMTEXT NOT NULL,
  moderation_status ENUM('visible','hidden','removed') NOT NULL DEFAULT 'visible',
  is_pinned    TINYINT(1) NOT NULL DEFAULT 0,
  is_locked    TINYINT(1) NOT NULL DEFAULT 0,
  moderated_by BIGINT UNSIGNED NULL,
  moderated_at DATETIME NULL,
  moderation_reason VARCHAR(500) NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (thread_id),
  KEY idx_threads_category (category_id),
  KEY idx_threads_creator (creator_id),
  KEY idx_forum_threads_moderation (moderation_status, is_pinned),
  CONSTRAINT fk_threads_category FOREIGN KEY (category_id) REFERENCES forum_categories(category_id) ON DELETE CASCADE,
  CONSTRAINT fk_threads_creator  FOREIGN KEY (creator_id)  REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_forum_threads_moderated_by FOREIGN KEY (moderated_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Reports (polymorphic target: target_type + target_id, no FK) ----------
CREATE TABLE IF NOT EXISTS reports (
  report_id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reporter_id       BIGINT UNSIGNED NOT NULL,
  reported_user_id  BIGINT UNSIGNED NULL,
  target_type       ENUM('content','artwork','feed_post','forum_thread','user') NOT NULL,
  target_id         BIGINT UNSIGNED NOT NULL,
  category          ENUM('inappropriate','cyberbullying','copyright','scam','other') NOT NULL DEFAULT 'other',
  reason            TEXT NOT NULL,
  reviewed_by       BIGINT UNSIGNED NULL,
  resolution_note   TEXT NULL,
  resolved_at       DATETIME NULL,
  status            ENUM('open','reviewing','resolved','dismissed') NOT NULL DEFAULT 'open',
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (report_id),
  KEY idx_reports_target (target_type, target_id),
  KEY idx_reports_status (status),
  KEY idx_reports_reporter (reporter_id),
  KEY idx_reports_reported_user (reported_user_id),
  KEY idx_reports_reviewed_by (reviewed_by),
  CONSTRAINT fk_reports_reporter      FOREIGN KEY (reporter_id)      REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_reports_reported_user FOREIGN KEY (reported_user_id) REFERENCES users(user_id) ON DELETE SET NULL,
  CONSTRAINT fk_reports_reviewed_by   FOREIGN KEY (reviewed_by)       REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS moderation_violations (
  violation_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  report_id BIGINT UNSIGNED NOT NULL,
  violation_type ENUM('inappropriate','cyberbullying','copyright','scam','other') NOT NULL,
  severity ENUM('low','medium','high') NOT NULL DEFAULT 'medium',
  action_taken ENUM('none','warning','remove_content','suspend','ban') NOT NULL DEFAULT 'none',
  confirmed_by BIGINT UNSIGNED NULL,
  confirmed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolution_note TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (violation_id),
  UNIQUE KEY uq_moderation_violations_report (report_id),
  KEY idx_moderation_violations_user_time (user_id, confirmed_at),
  KEY idx_moderation_violations_type (violation_type),
  CONSTRAINT fk_moderation_violations_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_moderation_violations_report FOREIGN KEY (report_id) REFERENCES reports(report_id) ON DELETE CASCADE,
  CONSTRAINT fk_moderation_violations_confirmed_by FOREIGN KEY (confirmed_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS moderation_evidence (
  evidence_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  report_id BIGINT UNSIGNED NOT NULL,
  kind ENUM('text_snapshot','media_reference','url','document_reference') NOT NULL DEFAULT 'text_snapshot',
  title VARCHAR(255) NULL,
  content_snapshot LONGTEXT NULL,
  storage_key VARCHAR(2048) NULL,
  sha256 CHAR(64) NOT NULL,
  captured_by BIGINT UNSIGNED NULL,
  captured_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  legal_hold BOOLEAN NOT NULL DEFAULT TRUE,
  metadata JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (evidence_id),
  KEY idx_moderation_evidence_report (report_id),
  KEY idx_moderation_evidence_sha (sha256),
  CONSTRAINT fk_moderation_evidence_report FOREIGN KEY (report_id) REFERENCES reports(report_id) ON DELETE CASCADE,
  CONSTRAINT fk_moderation_evidence_captured_by FOREIGN KEY (captured_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS moderation_legal_cases (
  case_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  case_reference VARCHAR(64) NOT NULL,
  title VARCHAR(255) NULL,
  status ENUM('draft','prepared','closed') NOT NULL DEFAULT 'prepared',
  snapshot_json LONGTEXT NOT NULL,
  sha256 CHAR(64) NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (case_id),
  UNIQUE KEY uq_moderation_legal_cases_reference (case_reference),
  KEY idx_moderation_legal_cases_status (status),
  KEY idx_moderation_legal_cases_created (created_at),
  CONSTRAINT fk_moderation_legal_cases_created_by FOREIGN KEY (created_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS moderation_legal_case_items (
  item_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  case_id BIGINT UNSIGNED NOT NULL,
  report_id BIGINT UNSIGNED NULL,
  evidence_id BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (item_id),
  UNIQUE KEY uq_moderation_legal_case_items (case_id, report_id, evidence_id),
  KEY idx_moderation_legal_case_items_report (report_id),
  KEY idx_moderation_legal_case_items_evidence (evidence_id),
  CONSTRAINT fk_moderation_legal_case_items_case FOREIGN KEY (case_id) REFERENCES moderation_legal_cases(case_id) ON DELETE CASCADE,
  CONSTRAINT fk_moderation_legal_case_items_report FOREIGN KEY (report_id) REFERENCES reports(report_id) ON DELETE SET NULL,
  CONSTRAINT fk_moderation_legal_case_items_evidence FOREIGN KEY (evidence_id) REFERENCES moderation_evidence(evidence_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Added in dev ERD changes (20261117000001-schema-additions) ----------
CREATE TABLE IF NOT EXISTS password_resets (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64) NOT NULL,
  expires_at  DATETIME NOT NULL,
  used_at     DATETIME NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pwreset_hash (token_hash),
  KEY idx_pwreset_user (user_id),
  CONSTRAINT fk_pwreset_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  log_id       BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  actor_id     BIGINT UNSIGNED NULL,
  action       VARCHAR(100) NOT NULL,
  target_type  VARCHAR(50) NULL,
  target_id    VARCHAR(64) NULL,
  meta         JSON NULL,
  ip           VARCHAR(45) NULL,
  request_id   VARCHAR(64) NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (log_id),
  KEY idx_audit_actor (actor_id),
  KEY idx_audit_target (target_type, target_id),
  KEY idx_audit_created (created_at),
  CONSTRAINT fk_audit_actor FOREIGN KEY (actor_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  notification_id  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id          BIGINT UNSIGNED NOT NULL,
  type             VARCHAR(50) NOT NULL,
  payload          JSON NULL,
  read_at          DATETIME NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (notification_id),
  KEY idx_notif_user_read (user_id, read_at),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tags (
  tag_id  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name    VARCHAR(100) NOT NULL,
  slug    VARCHAR(120) NOT NULL,
  type    ENUM('genre','theme','general') NOT NULL DEFAULT 'general',
  PRIMARY KEY (tag_id),
  UNIQUE KEY uq_tags_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- taggable_type/taggable_id are polymorphic (no FK)
CREATE TABLE IF NOT EXISTS taggings (
  tagging_id     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tag_id         BIGINT UNSIGNED NOT NULL,
  taggable_type  ENUM('content','artwork') NOT NULL,
  taggable_id    BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (tagging_id),
  UNIQUE KEY uq_tagging (tag_id, taggable_type, taggable_id),
  KEY idx_tagging_target (taggable_type, taggable_id),
  CONSTRAINT fk_tagging_tag FOREIGN KEY (tag_id) REFERENCES tags(tag_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chapter_pages (
  page_id      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  chapter_id   BIGINT UNSIGNED NOT NULL,
  page_number  INT NOT NULL,
  media_url    VARCHAR(2048) NOT NULL COMMENT 'storage key',
  width        INT NULL,
  height       INT NULL,
  PRIMARY KEY (page_id),
  UNIQUE KEY uq_chapter_page (chapter_id, page_number),
  CONSTRAINT fk_pages_chapter FOREIGN KEY (chapter_id) REFERENCES chapters(chapter_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tips (
  tip_id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  from_user_id     BIGINT UNSIGNED NOT NULL,
  to_creator_id    BIGINT UNSIGNED NOT NULL,
  amount           DECIMAL(10,2) NOT NULL,
  currency         CHAR(3) NOT NULL DEFAULT 'USD',
  platform_fee     DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  message          VARCHAR(500) NULL,
  payment_status   ENUM('pending','reserved','paid','failed','refunded') NOT NULL DEFAULT 'pending',
  external_gateway_ref VARCHAR(255) NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (tip_id),
  KEY idx_tips_from (from_user_id),
  KEY idx_tips_to (to_creator_id),
  CONSTRAINT fk_tips_from FOREIGN KEY (from_user_id)  REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_tips_to   FOREIGN KEY (to_creator_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS commissions (
  commission_id   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  client_id       BIGINT UNSIGNED NOT NULL,
  creator_id      BIGINT UNSIGNED NOT NULL,
  title           VARCHAR(255) NOT NULL,
  price           DECIMAL(10,2) NOT NULL,
  status          ENUM('requested','accepted','in_progress','delivered','completed','cancelled') NOT NULL DEFAULT 'requested',
  payment_status  ENUM('unpaid','escrow','paid','refunded') NOT NULL DEFAULT 'unpaid',
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (commission_id),
  KEY idx_comm_client (client_id),
  KEY idx_comm_creator (creator_id),
  CONSTRAINT fk_comm_client  FOREIGN KEY (client_id)  REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_comm_creator FOREIGN KEY (creator_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- target_type/target_id polymorphic (no FK)
CREATE TABLE IF NOT EXISTS comments (
  comment_id   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      BIGINT UNSIGNED NOT NULL,
  target_type  ENUM('content','chapter','artwork','feed_post','comment','forum_thread','forum_reply') NOT NULL,
  target_id    BIGINT UNSIGNED NOT NULL,
  parent_id    BIGINT UNSIGNED NULL,
  body         TEXT NOT NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (comment_id),
  KEY idx_comments_target (target_type, target_id),
  KEY idx_comments_user (user_id),
  KEY idx_comments_parent (parent_id),
  CONSTRAINT fk_comments_user   FOREIGN KEY (user_id)   REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_comments_parent FOREIGN KEY (parent_id) REFERENCES comments(comment_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS forum_replies (
  reply_id    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  thread_id   BIGINT UNSIGNED NOT NULL,
  user_id     BIGINT UNSIGNED NOT NULL,
  parent_id   BIGINT UNSIGNED NULL,
  body        TEXT NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (reply_id),
  KEY idx_replies_thread (thread_id, created_at),
  KEY idx_replies_user (user_id),
  KEY idx_replies_parent (parent_id),
  CONSTRAINT fk_replies_thread FOREIGN KEY (thread_id) REFERENCES forum_threads(thread_id) ON DELETE CASCADE,
  CONSTRAINT fk_replies_user   FOREIGN KEY (user_id)   REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_replies_parent FOREIGN KEY (parent_id) REFERENCES forum_replies(reply_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- target_type/target_id polymorphic (no FK)
CREATE TABLE IF NOT EXISTS likes (
  like_id      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      BIGINT UNSIGNED NOT NULL,
  target_type  ENUM('feed_post','artwork','content','comment','forum_thread','forum_reply') NOT NULL,
  target_id    BIGINT UNSIGNED NOT NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (like_id),
  UNIQUE KEY uq_like (user_id, target_type, target_id),
  KEY idx_likes_target (target_type, target_id),
  CONSTRAINT fk_likes_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS follows (
  follow_id     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  follower_id   BIGINT UNSIGNED NOT NULL,
  following_id  BIGINT UNSIGNED NOT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (follow_id),
  UNIQUE KEY uq_follow (follower_id, following_id),
  KEY idx_follow_following (following_id),
  CONSTRAINT fk_follow_follower  FOREIGN KEY (follower_id)  REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_follow_following FOREIGN KEY (following_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT chk_follow_not_self CHECK (follower_id <> following_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shares (
  share_id    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NOT NULL,
  post_id     BIGINT UNSIGNED NOT NULL,
  comment     VARCHAR(500) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (share_id),
  KEY idx_shares_user (user_id),
  KEY idx_shares_post (post_id),
  CONSTRAINT fk_shares_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_shares_post FOREIGN KEY (post_id) REFERENCES feed_posts(post_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE feed_posts
  ADD CONSTRAINT fk_feed_posts_forum_thread FOREIGN KEY (forum_thread_id) REFERENCES forum_threads(thread_id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_feed_posts_forum_category FOREIGN KEY (forum_category_id) REFERENCES forum_categories(category_id) ON DELETE SET NULL;

SET FOREIGN_KEY_CHECKS = 1;

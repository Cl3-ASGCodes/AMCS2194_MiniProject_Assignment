const T = ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

module.exports = {
  up: async ({ context: qi }) => {
    await qi.sequelize.query(`CREATE TABLE IF NOT EXISTS ad_events (
      event_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      ad_id BIGINT UNSIGNED NOT NULL,
      event_type ENUM('impression','click') NOT NULL,
      visitor_key VARCHAR(64) NOT NULL,
      event_day DATE NOT NULL,
      user_id BIGINT UNSIGNED NULL,
      request_id VARCHAR(64) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (event_id),
      UNIQUE KEY uq_ad_events_dedupe (ad_id, event_type, visitor_key, event_day),
      KEY idx_ad_events_created (created_at),
      KEY idx_ad_events_ad_type (ad_id, event_type, created_at),
      CONSTRAINT fk_ad_events_ad FOREIGN KEY (ad_id) REFERENCES ad_posts(ad_id) ON DELETE CASCADE,
      CONSTRAINT fk_ad_events_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE SET NULL)${T}`);

    await qi.sequelize.query(`CREATE TABLE IF NOT EXISTS ad_event_daily (
      ad_id BIGINT UNSIGNED NOT NULL,
      event_day DATE NOT NULL,
      impressions BIGINT UNSIGNED NOT NULL DEFAULT 0,
      clicks BIGINT UNSIGNED NOT NULL DEFAULT 0,
      PRIMARY KEY (ad_id, event_day),
      KEY idx_ad_event_daily_day (event_day),
      CONSTRAINT fk_ad_event_daily_ad FOREIGN KEY (ad_id) REFERENCES ad_posts(ad_id) ON DELETE CASCADE)${T}`);

    await qi.sequelize.query(`CREATE TABLE IF NOT EXISTS request_metrics_minute (
      bucket_start DATETIME NOT NULL,
      status_class VARCHAR(8) NOT NULL,
      requests INT UNSIGNED NOT NULL DEFAULT 0,
      errors INT UNSIGNED NOT NULL DEFAULT 0,
      duration_sum_ms BIGINT UNSIGNED NOT NULL DEFAULT 0,
      duration_max_ms INT UNSIGNED NOT NULL DEFAULT 0,
      PRIMARY KEY (bucket_start, status_class),
      KEY idx_request_metrics_bucket (bucket_start))${T}`);

    await qi.sequelize.query(`CREATE TABLE IF NOT EXISTS request_error_logs (
      error_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      request_id VARCHAR(64) NULL,
      method VARCHAR(10) NOT NULL,
      path VARCHAR(500) NOT NULL,
      status SMALLINT UNSIGNED NOT NULL,
      error_code VARCHAR(64) NULL,
      message TEXT NULL,
      user_id BIGINT UNSIGNED NULL,
      duration_ms INT UNSIGNED NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (error_id),
      KEY idx_request_error_logs_created (created_at),
      KEY idx_request_error_logs_status (status),
      KEY idx_request_error_logs_request (request_id),
      CONSTRAINT fk_request_error_logs_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE SET NULL)${T}`);
  },
  down: async ({ context: qi }) => {
    await qi.dropTable('request_error_logs');
    await qi.dropTable('request_metrics_minute');
    await qi.dropTable('ad_event_daily');
    await qi.dropTable('ad_events');
  },
};

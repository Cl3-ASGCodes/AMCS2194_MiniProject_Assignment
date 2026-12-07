const tolerant = async (qi, sql) => {
  try { await qi.sequelize.query(sql); }
  catch (e) { if (!/Duplicate|already exists/i.test(e.message)) throw e; }
};

const T = ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

module.exports = {
  up: async ({ context: qi }) => {
    await qi.sequelize.query("ALTER TABLE reports MODIFY category ENUM('inappropriate','cyberbullying','copyright','scam','other') NOT NULL DEFAULT 'other'");

    await tolerant(qi, `CREATE TABLE IF NOT EXISTS moderation_violations (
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
    )${T}`);

    await tolerant(qi, `CREATE TABLE IF NOT EXISTS moderation_evidence (
      evidence_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      report_id BIGINT UNSIGNED NOT NULL,
      kind ENUM('text_snapshot','media_reference','url','document_reference') NOT NULL DEFAULT 'text_snapshot',
      title VARCHAR(255) NULL,
      content_snapshot LONGTEXT NULL,
      storage_key VARCHAR(512) NULL,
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
    )${T}`);

    await tolerant(qi, `CREATE TABLE IF NOT EXISTS moderation_legal_cases (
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
    )${T}`);

    await tolerant(qi, `CREATE TABLE IF NOT EXISTS moderation_legal_case_items (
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
    )${T}`);
  },
  down: async ({ context: qi }) => {
    await tolerant(qi, 'DROP TABLE IF EXISTS moderation_legal_case_items');
    await tolerant(qi, 'DROP TABLE IF EXISTS moderation_legal_cases');
    await tolerant(qi, 'DROP TABLE IF EXISTS moderation_evidence');
    await tolerant(qi, 'DROP TABLE IF EXISTS moderation_violations');
    await qi.sequelize.query("ALTER TABLE reports MODIFY category ENUM('inappropriate','cyberbullying','copyright','other') NOT NULL DEFAULT 'other'");
  },
};

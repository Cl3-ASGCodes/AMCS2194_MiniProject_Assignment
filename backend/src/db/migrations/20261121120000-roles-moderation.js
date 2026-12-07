const T = ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

const tolerant = async (qi, sql) => {
  try { await qi.sequelize.query(sql); }
  catch (e) { if (!/Duplicate|already exists/i.test(e.message)) throw e; }
};

const addColumns = async (qi, table, columns) => {
  const existing = await qi.describeTable(table);
  for (const [name, def] of Object.entries(columns)) {
    if (!existing[name]) await qi.sequelize.query(`ALTER TABLE ${table} ADD COLUMN ${name} ${def}`);
  }
};

module.exports = {
  up: async ({ context: qi }) => {
    await qi.sequelize.query(`CREATE TABLE IF NOT EXISTS roles (
      role_id TINYINT UNSIGNED NOT NULL AUTO_INCREMENT,
      role_name VARCHAR(48) NOT NULL,
      PRIMARY KEY (role_id),
      UNIQUE KEY uq_roles_name (role_name))${T}`);
    await qi.sequelize.query(`CREATE TABLE IF NOT EXISTS user_roles (
      user_role_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      user_id BIGINT UNSIGNED NOT NULL,
      role_id TINYINT UNSIGNED NOT NULL,
      scope_type VARCHAR(32) NULL,
      scope_id BIGINT UNSIGNED NULL,
      assigned_by BIGINT UNSIGNED NULL,
      assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      revoked_at DATETIME NULL,
      eligibility JSON NULL,
      PRIMARY KEY (user_role_id),
      KEY idx_user_roles_user (user_id, revoked_at),
      KEY idx_user_roles_role (role_id, revoked_at),
      KEY idx_user_roles_scope (scope_type, scope_id, role_id),
      UNIQUE KEY uq_user_roles_assignment (user_id, role_id, scope_type, scope_id, revoked_at),
      CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
      CONSTRAINT fk_user_roles_role FOREIGN KEY (role_id) REFERENCES roles(role_id),
      CONSTRAINT fk_user_roles_assigned_by FOREIGN KEY (assigned_by) REFERENCES users(user_id) ON DELETE SET NULL)${T}`);

    await qi.sequelize.query(`CREATE TABLE IF NOT EXISTS reports (
      report_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      reporter_id BIGINT UNSIGNED NOT NULL,
      reported_user_id BIGINT UNSIGNED NULL,
      target_type ENUM('content','artwork','feed_post','forum_thread','user') NOT NULL,
      target_id BIGINT UNSIGNED NOT NULL,
      category ENUM('inappropriate','cyberbullying','copyright','other') NOT NULL DEFAULT 'other',
      reason TEXT NOT NULL,
      reviewed_by BIGINT UNSIGNED NULL,
      resolution_note TEXT NULL,
      resolved_at DATETIME NULL,
      status ENUM('open','reviewing','resolved','dismissed') NOT NULL DEFAULT 'open',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (report_id),
      KEY idx_reports_target (target_type, target_id),
      KEY idx_reports_status (status),
      KEY idx_reports_reporter (reporter_id),
      KEY idx_reports_reported_user (reported_user_id),
      KEY idx_reports_reviewed_by (reviewed_by),
      CONSTRAINT fk_reports_reporter FOREIGN KEY (reporter_id) REFERENCES users(user_id) ON DELETE CASCADE,
      CONSTRAINT fk_reports_reported_user FOREIGN KEY (reported_user_id) REFERENCES users(user_id) ON DELETE SET NULL,
      CONSTRAINT fk_reports_reviewed_by FOREIGN KEY (reviewed_by) REFERENCES users(user_id) ON DELETE SET NULL)${T}`);

    await qi.sequelize.query("INSERT IGNORE INTO roles (role_id, role_name) VALUES (1,'user'),(2,'creator'),(3,'moderator'),(4,'admin'),(5,'post_moderator'),(6,'forum_moderator'),(7,'forum_owner')");
    await qi.sequelize.query(`INSERT INTO user_roles (user_id, role_id, assigned_at)
      SELECT u.user_id, r.role_id, u.created_at
      FROM users u
      JOIN roles r ON r.role_name = u.role
      WHERE r.role_name IN ('user','creator','moderator','admin')
        AND NOT EXISTS (
          SELECT 1 FROM user_roles ur
          WHERE ur.user_id = u.user_id AND ur.role_id = r.role_id
            AND ur.scope_type IS NULL AND ur.scope_id IS NULL AND ur.revoked_at IS NULL)`);
    await qi.sequelize.query("UPDATE users SET role = 'user' WHERE role IN ('creator','moderator')");
    await qi.sequelize.query("ALTER TABLE users MODIFY role ENUM('user','admin') NOT NULL DEFAULT 'user'");

    await addColumns(qi, 'forum_categories', {
      owner_id: 'BIGINT UNSIGNED NULL',
    });
    await tolerant(qi, 'ALTER TABLE forum_categories ADD CONSTRAINT fk_forum_categories_owner FOREIGN KEY (owner_id) REFERENCES users(user_id) ON DELETE SET NULL');
    await tolerant(qi, 'ALTER TABLE forum_categories ADD INDEX idx_forum_categories_owner (owner_id)');

    const moderationColumns = {
      moderation_status: "ENUM('visible','hidden','removed') NOT NULL DEFAULT 'visible'",
      is_pinned: 'TINYINT(1) NOT NULL DEFAULT 0',
      is_locked: 'TINYINT(1) NOT NULL DEFAULT 0',
      moderated_by: 'BIGINT UNSIGNED NULL',
      moderated_at: 'DATETIME NULL',
      moderation_reason: 'VARCHAR(500) NULL',
    };
    await addColumns(qi, 'forum_threads', moderationColumns);
    await addColumns(qi, 'feed_posts', {
      ...moderationColumns,
      forum_thread_id: 'BIGINT UNSIGNED NULL',
      forum_category_id: 'BIGINT UNSIGNED NULL',
    });

    for (const table of ['forum_threads', 'feed_posts']) {
      await tolerant(qi, `ALTER TABLE ${table} ADD CONSTRAINT fk_${table}_moderated_by FOREIGN KEY (moderated_by) REFERENCES users(user_id) ON DELETE SET NULL`);
      await tolerant(qi, `ALTER TABLE ${table} ADD INDEX idx_${table}_moderation (moderation_status, is_pinned)`);
    }
    await tolerant(qi, 'ALTER TABLE feed_posts ADD CONSTRAINT fk_feed_posts_forum_thread FOREIGN KEY (forum_thread_id) REFERENCES forum_threads(thread_id) ON DELETE SET NULL');
    await tolerant(qi, 'ALTER TABLE feed_posts ADD CONSTRAINT fk_feed_posts_forum_category FOREIGN KEY (forum_category_id) REFERENCES forum_categories(category_id) ON DELETE SET NULL');
    await tolerant(qi, 'ALTER TABLE feed_posts ADD INDEX idx_feed_posts_forum (forum_category_id, forum_thread_id)');
  },
  down: async ({ context: qi }) => {
    for (const [table, name] of [
      ['feed_posts', 'fk_feed_posts_forum_category'],
      ['feed_posts', 'fk_feed_posts_forum_thread'],
      ['feed_posts', 'fk_feed_posts_moderated_by'],
      ['forum_threads', 'fk_forum_threads_moderated_by'],
      ['forum_categories', 'fk_forum_categories_owner'],
    ]) await tolerant(qi, `ALTER TABLE ${table} DROP FOREIGN KEY ${name}`);
    for (const column of ['moderation_status', 'is_pinned', 'is_locked', 'moderated_by', 'moderated_at', 'moderation_reason', 'forum_thread_id', 'forum_category_id']) await tolerant(qi, `ALTER TABLE feed_posts DROP COLUMN ${column}`);
    for (const column of ['moderation_status', 'is_pinned', 'is_locked', 'moderated_by', 'moderated_at', 'moderation_reason']) await tolerant(qi, `ALTER TABLE forum_threads DROP COLUMN ${column}`);
    await tolerant(qi, 'ALTER TABLE forum_categories DROP COLUMN owner_id');
    await qi.dropTable('reports');
    await qi.dropTable('user_roles');
    await qi.dropTable('roles');
    await qi.sequelize.query("ALTER TABLE users MODIFY role ENUM('user','creator','moderator','admin') NOT NULL DEFAULT 'user'");
  },
};

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const mysql = require('mysql2/promise');
const env = require('../config/env');
const sequelize = require('./index');
const umzug = require('./migrate');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');
const cache = require('../services/cache');

const LOCK_KEY = 'db-reset:lock';
const LOCK_TTL_SECONDS = 600;
const SYSTEM_SCHEMAS = new Set(['mysql', 'information_schema', 'performance_schema', 'sys']);
const COUNT_TABLES = {
  users: 'users',
  marketplace_items: 'items',
  subscription_tiers: 'tiers',
  purchases: 'purchases',
  feed_posts: 'posts',
};

const assertResetAllowed = ({ confirmDbName, config = env } = {}) => {
  if (config.NODE_ENV === 'production') throw new AppError(403, 'DB_RESET_PRODUCTION', 'Database reset is not allowed in production');
  if (config.ALLOW_DB_WIPE !== 'true') throw new AppError(403, 'DB_RESET_DISABLED', 'Database reset is disabled');
  if (typeof config.DB_NAME !== 'string' || !/^[A-Za-z0-9_]+$/.test(config.DB_NAME) || SYSTEM_SCHEMAS.has(config.DB_NAME.toLowerCase())) {
    throw new AppError(400, 'DB_RESET_INVALID_NAME', 'Invalid database name');
  }
  if (confirmDbName !== config.DB_NAME) throw new AppError(400, 'DB_RESET_CONFIRMATION', 'confirmDbName must match DB_NAME');
};

const connectionConfig = (database) => ({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  charset: 'utf8mb4',
  multipleStatements: false,
  ...(database ? { database } : {}),
});

const acquireLock = async () => {
  const token = `${process.pid}:${Date.now()}:${Math.random().toString(16).slice(2)}`;
  let result;
  try {
    result = await cache.redis.set(LOCK_KEY, token, 'NX', 'EX', LOCK_TTL_SECONDS);
  } catch (_) {
    throw new AppError(503, 'DB_RESET_LOCK_UNAVAILABLE', 'Database reset lock unavailable');
  }
  if (result !== 'OK') throw new AppError(409, 'DB_RESET_IN_PROGRESS', 'Database reset already running');
  return token;
};

const releaseLock = async (token) => {
  try {
    const current = await cache.redis.get(LOCK_KEY);
    if (current === token) await cache.redis.del(LOCK_KEY);
  } catch (_) { void 0; }
};

const recreateDatabase = async () => {
  let connection;
  try {
    connection = await mysql.createConnection(connectionConfig(env.DB_NAME));
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
    const [tables] = await connection.query(
      'SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?',
      [env.DB_NAME],
    );
    for (const table of tables) {
      const name = String(table.name).replace(/`/g, '``');
      await connection.query(`DROP TABLE IF EXISTS \`${name}\``);
    }
    await connection.query('SET FOREIGN_KEY_CHECKS = 1');
  } catch (err) {
    if (['ER_DBACCESS_DENIED_ERROR', 'ER_ACCESS_DENIED_ERROR', 'ER_CREATE_DB_WITH_READ_ONLY'].includes(err.code)) {
      throw new AppError(503, 'DB_RESET_PRIVILEGES', 'Database user lacks CREATE/DROP privileges');
    }
    throw err;
  } finally {
    if (connection) {
      try { await connection.query('SET FOREIGN_KEY_CHECKS = 1'); } catch (_) { void 0; }
      try { await connection.end(); } catch (_) { void 0; }
    }
  }
};

const splitSqlStatements = (sql) => sql.split(/;[ \t]*\r?\n/).map((statement) => statement.trim()).filter(Boolean);

const applySeedSql = async () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'seed.sql'), 'utf8');
  const statements = splitSqlStatements(sql);
  const connection = await mysql.createConnection(connectionConfig(env.DB_NAME));
  let failed = false;
  try {
    for (const statement of statements) await connection.query(statement);
  } catch (err) {
    failed = true;
    throw err;
  } finally {
    try {
      if (failed) await connection.query('ROLLBACK');
      await connection.query('SET FOREIGN_KEY_CHECKS = 1');
    } catch (_) { void 0; }
    try { await connection.end(); } catch (_) { void 0; }
  }
  return statements.length;
};

const countRows = async () => {
  const counts = {};
  for (const [table, key] of Object.entries(COUNT_TABLES)) {
    const [rows] = await sequelize.query(`SELECT COUNT(*) AS count FROM \`${table}\``);
    counts[key] = Number(rows[0].count);
  }
  return counts;
};

const resetDatabase = async ({ confirmDbName, logger: log = logger } = {}) => {
  assertResetAllowed({ confirmDbName });
  const startedAt = Date.now();
  const lockToken = await acquireLock();
  try {
    log.warn('database reset started', { database: env.DB_NAME, nodeEnv: env.NODE_ENV });
    await recreateDatabase();
    await sequelize.authenticate();
    await umzug.up();
    const migrations = (await umzug.executed()).map((migration) => migration.name);
    const seedStatements = await applySeedSql();
    await cache.invalidate(['actor:*', 'acct:*', 'http:*', 'fx:*', 'translate:*']);
    const counts = await countRows();
    const summary = {
      database: env.DB_NAME,
      migrations,
      seedStatements,
      counts,
      durationMs: Date.now() - startedAt,
      hint: 'Mint a new dev token after reset',
    };
    log.warn('database reset completed', summary);
    return summary;
  } catch (err) {
    log.error('database reset failed', { database: env.DB_NAME, error: err.message });
    throw err;
  } finally {
    await releaseLock(lockToken);
  }
};

const cliConfirm = async () => {
  const flag = process.argv.slice(2).find((arg) => arg.startsWith('--confirm='));
  if (flag) return flag.slice('--confirm='.length);
  if (!process.stdin.isTTY) throw new AppError(400, 'DB_RESET_CONFIRMATION', 'Pass --confirm=<DB_NAME> for non-interactive resets');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await new Promise((resolve) => rl.question(`Type database name to reset (${env.DB_NAME}): `, resolve));
  } finally {
    rl.close();
  }
};

module.exports = { resetDatabase, recreateDatabase, assertResetAllowed, splitSqlStatements };

if (require.main === module) {
  (async () => {
    const confirmDbName = await cliConfirm();
    try {
      const summary = await resetDatabase({ confirmDbName, logger: console });
      console.log(JSON.stringify(summary, null, 2));
    } finally {
      await sequelize.close();
      cache.redis.disconnect();
    }
  })().catch((e) => { console.error(e); process.exit(1); });
}

// STARTER PLACEHOLDER: replace with your real API.
// It only proves the stack works: it checks MySQL and Redis and answers /api/v1/health.
const express = require('express');
const mysql = require('mysql2/promise');
const Redis = require('ioredis');

const app = express();
const PORT = process.env.PORT || 5000;

async function checkMysql() {
  let conn;
  try {
    conn = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      connectTimeout: 3000,
    });
    await conn.query('SELECT 1');
    return 'ok';
  } catch (e) {
    return 'error: ' + e.message;
  } finally {
    if (conn) await conn.end().catch(() => {});
  }
}

async function checkRedis() {
  const r = new Redis({
    host: process.env.REDIS_HOST,
    port: Number(process.env.REDIS_PORT) || 6379,
    password: process.env.REDIS_PASSWORD,
    lazyConnect: true,
    connectTimeout: 3000,
    maxRetriesPerRequest: 1,
    retryStrategy: () => null,
  });
  r.on('error', () => {});
  try {
    await r.connect();
    await r.ping();
    return 'ok';
  } catch (e) {
    return 'error: ' + e.message;
  } finally {
    r.disconnect();
  }
}

app.get(['/api/health', '/api/v1/health'], async (req, res) => {
  const [database, redis] = await Promise.all([checkMysql(), checkRedis()]);
  res.json({ api: 'ok', database, redis, time: new Date().toISOString() });
});

app.listen(PORT, '0.0.0.0', () => console.log(`Backend listening on port ${PORT}`));

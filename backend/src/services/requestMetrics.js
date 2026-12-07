const { QueryTypes } = require('sequelize');
const { sequelize, RequestErrorLog } = require('../db/models');
const env = require('../config/env');

const BUCKET_MS = 60_000;

const normalizePath = (value) => String(value || '/').split('?')[0]
  .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '/:uuid')
  .replace(/\/\d+(?=\/|$)/g, '/:id');

const record = async (req, res, durationMs) => {
  const status = res.statusCode || 500;
  const bucket = new Date(Math.floor(Date.now() / BUCKET_MS) * BUCKET_MS);
  const statusClass = `${Math.floor(status / 100)}xx`;
  const duration = Math.max(0, Math.round(Number(durationMs) || 0));
  const isError = status >= 400 ? 1 : 0;

  await sequelize.query(`INSERT INTO request_metrics_minute
    (bucket_start, status_class, requests, errors, duration_sum_ms, duration_max_ms)
    VALUES (:bucket, :statusClass, 1, :isError, :duration, :duration)
    ON DUPLICATE KEY UPDATE
      requests = requests + 1,
      errors = errors + VALUES(errors),
      duration_sum_ms = duration_sum_ms + VALUES(duration_sum_ms),
      duration_max_ms = GREATEST(duration_max_ms, VALUES(duration_max_ms))`, {
    replacements: { bucket, statusClass, isError, duration },
    type: QueryTypes.INSERT,
  });

  if (isError) {
    const message = res.locals?.apiErrorMessage;
    await RequestErrorLog.create({
      requestId: req.id || null,
      method: String(req.method || 'GET').slice(0, 10),
      path: normalizePath(req.originalUrl).slice(0, 500),
      status,
      errorCode: res.locals?.apiErrorCode ? String(res.locals.apiErrorCode).slice(0, 64) : null,
      message: message ? String(message).slice(0, 500) : null,
      userId: req.user?.id || null,
      durationMs: duration,
    });
  }
};

const observe = (req, res, durationMs) => {
  if (env.NODE_ENV === 'test' && process.env.METRICS_IN_TESTS !== '1') return;
  Promise.resolve(record(req, res, durationMs)).catch(() => {});
};

module.exports = { observe, record, normalizePath };

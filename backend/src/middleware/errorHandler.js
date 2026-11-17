const logger = require('../utils/logger');

const notFound = (req, res) =>
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let status = err.status || 500;
  let code = err.code || 'INTERNAL';
  if (err.type === 'entity.parse.failed') { status = 400; code = 'BAD_JSON'; }
  if (err.name === 'SequelizeUniqueConstraintError') { status = 409; code = 'CONFLICT'; }
  if (err.name === 'ZodError') {
    return res.status(400).json({ error: { code: 'VALIDATION', message: 'Invalid request', details: err.issues, requestId: req.id } });
  }
  if (status >= 500) logger.error('unhandled', { id: req.id, err: err.stack });
  res.status(status).json({
    error: { code, message: status >= 500 ? 'Server error' : err.message, requestId: req.id },
  });
};
module.exports = { notFound, errorHandler };

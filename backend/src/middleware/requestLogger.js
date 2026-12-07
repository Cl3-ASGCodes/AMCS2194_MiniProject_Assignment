const logger = require('../utils/logger');
const requestMetrics = require('../services/requestMetrics');
module.exports = (req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    logger.info('request', {
      id: req.id, method: req.method, path: req.originalUrl,
      status: res.statusCode, ms, user: req.user?.id,
    });
    requestMetrics.observe(req, res, ms);
  });
  next();
};

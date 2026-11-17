const logger = require('../utils/logger');
module.exports = (req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    logger.info('request', {
      id: req.id, method: req.method, path: req.originalUrl,
      status: res.statusCode, ms: Date.now() - start, user: req.user?.id,
    });
  });
  next();
};

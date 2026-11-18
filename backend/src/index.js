const http = require('http');
const env = require('./config/env');
const logger = require('./utils/logger');
const app = require('./app');
const { sequelize } = require('./db/models');
const sockets = require('./sockets');
const queues = require('./queues');
const { redis } = require('./services/cache');
require('./listeners');

(async () => {
  await sequelize.authenticate();
  logger.info('db connected');

  const server = http.createServer(app);
  sockets.init(server); // chat and other modules plug in with sockets.registerHandler(...)
  server.listen(env.PORT, () => logger.info(`api listening on ${env.PORT}`));

  const shutdown = async (sig) => {
    logger.info(`${sig} received, shutting down`);
    server.close(async () => {
      await Promise.allSettled([sequelize.close(), queues.closeAll(), redis.quit()]);
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
})().catch((e) => { logger.error('startup failed', { err: e.stack }); process.exit(1); });

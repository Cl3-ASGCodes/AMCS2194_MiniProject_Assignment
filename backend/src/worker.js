const { Worker } = require('bullmq');
const logger = require('./utils/logger');
const { createConnection } = require('./services/cache');
const { getQueue, closeAll } = require('./queues');
require('./listeners'); // purge listeners must be loaded in the worker process too

const processors = {
  mail: { fn: require('./queues/processors/mail'), concurrency: 5 },
  retention: { fn: require('./queues/processors/retention'), concurrency: 1 },
  fx: { fn: require('./queues/processors/fx'), concurrency: 1 },
};

const workers = Object.entries(processors).map(([name, { fn, concurrency }]) => {
  const w = new Worker(name, fn, { connection: createConnection(), concurrency });
  w.on('failed', (job, err) => logger.error('job failed', { queue: name, job: job?.name, err: err.message }));
  w.on('completed', (job) => logger.debug('job done', { queue: name, job: job.name }));
  return w;
});

// Repeatable jobs (BullMQ v5 `pattern`; on v4 use `cron`). Safe to run on every boot: jobId dedupes.
getQueue('retention').add('sweep', {}, { repeat: { pattern: '0 3 * * *' }, jobId: 'retention-sweep' });
getQueue('fx').add('refresh', {}, { repeat: { every: 12 * 3600 * 1000 }, jobId: 'fx-refresh' });

logger.info('worker started');

const shutdown = async () => {
  await Promise.all(workers.map((w) => w.close()));
  await closeAll();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

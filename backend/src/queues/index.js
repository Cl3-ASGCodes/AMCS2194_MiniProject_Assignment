const { Queue } = require('bullmq');
const { createConnection } = require('../services/cache');

const NAMES = ['mail', 'retention', 'fx'];
const queues = {};

const getQueue = (name) => {
  if (!NAMES.includes(name)) throw new Error(`Unknown queue: ${name}`);
  if (!queues[name]) {
    queues[name] = new Queue(name, {
      connection: createConnection(),
      defaultJobOptions: { attempts: 3, backoff: { type: 'exponential', delay: 2000 }, removeOnComplete: 1000, removeOnFail: 5000 },
    });
  }
  return queues[name];
};

const enqueue = (name, jobName, data, opts) => getQueue(name).add(jobName, data, opts);
const closeAll = () => Promise.all(Object.values(queues).map((q) => q.close()));

module.exports = { NAMES, getQueue, enqueue, closeAll };

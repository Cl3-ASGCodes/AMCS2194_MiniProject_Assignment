// In-process event bus: modules react to each other without importing each other.
// Cross-process (API -> worker) work goes through BullMQ; the worker loads src/listeners.js too.
const { EventEmitter } = require('events');
const logger = require('../utils/logger');

const bus = new EventEmitter();
bus.setMaxListeners(50);

const EVENTS = {
  USER_CREATED: 'user.created',
  USER_DELETED: 'user.deleted', // soft delete requested; revoke sessions, hide content
  USER_PURGE: 'user.purge',     // retention window passed; modules erase their data for this user
  CONTENT_REPORTED: 'content.reported',
  CONTENT_REMOVED: 'content.removed',
};

const run = (name, payload) =>
  bus.listeners(name).map((l) =>
    Promise.resolve().then(() => l(payload)).catch((err) => {
      logger.error('event listener failed', { event: name, err: err.stack });
      throw err;
    }));

// Fire and forget: listener failures are logged, never thrown to the emitter.
const emit = (name, payload) => { Promise.allSettled(run(name, payload)); };
// Await every listener; returns true only if all succeeded (used by the purge job).
const emitAsync = async (name, payload) => (await Promise.allSettled(run(name, payload))).every((r) => r.status === 'fulfilled');
const on = (name, fn) => bus.on(name, fn);

module.exports = { EVENTS, emit, emitAsync, on };

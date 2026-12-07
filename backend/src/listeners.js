// Cross-module event wiring. Each module adds its own listener file here, e.g.
//   require('./modules/artwork/artwork.listeners');  // hides artwork on user.deleted, erases it on user.purge
const events = require('./services/events');
const tokens = require('./utils/tokens');
const cache = require('./services/cache');

events.on(events.EVENTS.USER_DELETED, async ({ userId }) => {
  await tokens.revokeAllForUser(userId);
  await cache.del(`acct:${userId}`);
});

// Retention window over: the users module deletes the row, or anonymises it if financial records must stay.
// Register other modules' purge listeners BEFORE relying on this: the user row goes when every listener has succeeded.
require('./modules/reports/reports.listeners'); // purge personal report data before the user row is removed
events.on(events.EVENTS.USER_PURGE, ({ userId }) => require('./modules/users/users.service').finalizePurge(userId));

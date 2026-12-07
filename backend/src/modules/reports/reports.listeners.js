const events = require('../../services/events');
const service = require('./reports.service');

events.on(events.EVENTS.USER_PURGE, ({ userId }) => service.purgeUser(userId));

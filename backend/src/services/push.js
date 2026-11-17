const env = require('../config/env');
const logger = require('../utils/logger');

let messaging = null;
const init = () => {
  if (messaging || !env.FIREBASE_SERVICE_ACCOUNT_JSON) return messaging;
  const admin = require('firebase-admin'); // optional dependency
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON)) });
  messaging = admin.messaging();
  return messaging;
};

// send(['deviceToken', ...], { title, body, data }). Returns tokens FCM says are dead so the caller can delete them.
// Mapping userId -> device tokens needs a table that belongs to the mobile/users work, so it is not here yet.
const send = async (tokens, { title, body, data = {} }) => {
  const m = init();
  if (!m) { logger.debug('push skipped: Firebase not configured'); return { sent: 0, failed: 0, invalidTokens: [], skipped: true }; }
  if (!tokens.length) return { sent: 0, failed: 0, invalidTokens: [] };
  const strData = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)]));
  const r = await m.sendEachForMulticast({ tokens, notification: { title, body }, data: strData });
  const invalidTokens = r.responses
    .map((x, i) => (!x.success && /registration-token-not-registered|invalid-argument/.test(x.error?.code || '') ? tokens[i] : null))
    .filter(Boolean);
  return { sent: r.successCount, failed: r.failureCount, invalidTokens };
};

module.exports = { send };

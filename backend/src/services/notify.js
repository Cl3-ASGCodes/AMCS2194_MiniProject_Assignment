const { Notification } = require('../db/models');
const logger = require('../utils/logger');

// notify(userId, 'comment.new', { postId, actorId }, { email: { text, url }, push: { title, body } })
// Always stores the row; real-time, email and push are best-effort extras.
const notify = async (userId, type, payload = {}, { email, push, transaction } = {}) => {
  const row = await Notification.create({ userId, type, payload }, { transaction });

  try { require('../sockets').emitToUser(userId, 'notification', row.toJSON()); }
  catch (_) { /* no socket server in this process (e.g. worker) */ }

  if (email) {
    try {
      const { User } = require('../db/models');
      const u = User && (await User.findByPk(userId, { attributes: ['email', 'language'] }));
      if (u?.email) await require('./mail').queueTemplate('notification', u.email, email, u.language || 'en');
    } catch (err) { logger.warn('notify email failed', { err: err.message }); }
  }
  // Push needs a device-token table (not built yet): see services/push.js
  return row;
};

module.exports = { notify };

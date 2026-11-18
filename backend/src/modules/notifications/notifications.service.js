const { Op } = require('sequelize');
const { Notification } = require('../../db/models');
const { paginate } = require('../../db/helpers');

exports.list = (userId, page, { unreadOnly } = {}) =>
  paginate(Notification, { where: { userId, ...(unreadOnly && { readAt: null }) } }, page);

exports.unreadCount = (userId) => Notification.count({ where: { userId, readAt: null } });

// no ids = mark everything read
exports.markRead = async (userId, ids) => {
  const [n] = await Notification.update(
    { readAt: new Date() },
    { where: { userId, readAt: null, ...(ids?.length && { id: { [Op.in]: ids } }) } },
  );
  return n;
};

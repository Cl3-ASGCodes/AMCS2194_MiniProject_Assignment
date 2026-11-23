const { Op } = require('sequelize');
const { User } = require('../../db/models');
const { paginate } = require('../../db/helpers');
const storage = require('../../services/storage');
const { loadActor } = require('../roles/roles.service');
const { setStatus } = require('../../services/userStatus');

const listUsers = async (query, page) => {
  const where = {};
  if (query.q) {
    where[Op.or] = [
      { username: { [Op.like]: `%${query.q}%` } },
      { email: { [Op.like]: `%${query.q}%` } },
      { displayName: { [Op.like]: `%${query.q}%` } },
    ];
  }
  if (query.accountStatus) where.accountStatus = query.accountStatus;
  if (query.role) where.role = query.role;
  const { rows, meta } = await paginate(User, { where }, page);
  const data = await Promise.all(rows.map(async (row) => {
    const actor = await loadActor(row.id);
    return {
      id: row.id,
      username: row.username,
      email: row.email,
      displayName: row.displayName,
      role: row.role,
      roles: actor?.roles || [row.role],
      accountStatus: row.accountStatus,
      avatarUrl: await storage.urlFor(row.avatarUrl),
      createdAt: row.createdAt,
    };
  }));
  return { rows: data, meta };
};

module.exports = { listUsers, setStatus };

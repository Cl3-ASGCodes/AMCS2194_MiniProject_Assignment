const { DeviceToken } = require('../../db/models');

const register = async (userId, { token, platform = 'web' }) => {
  const [row] = await DeviceToken.findOrCreate({
    where: { token },
    defaults: { userId, token, platform, lastSeenAt: new Date() },
  });
  if (String(row.userId) !== String(userId) || row.platform !== platform) {
    await row.update({ userId, platform, lastSeenAt: new Date() });
  } else {
    await row.update({ lastSeenAt: new Date() });
  }
  return row;
};

const unregister = async (userId, token) => {
  const n = await DeviceToken.destroy({ where: { userId, token } });
  return n;
};

const tokensForUser = async (userId) => {
  const rows = await DeviceToken.findAll({ where: { userId }, attributes: ['token'] });
  return rows.map((r) => r.token);
};

const pruneInvalid = async (tokens = []) => {
  if (!tokens.length) return 0;
  return DeviceToken.destroy({ where: { token: tokens } });
};

module.exports = { register, unregister, tokensForUser, pruneInvalid };

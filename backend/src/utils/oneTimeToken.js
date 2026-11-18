// Single-use tokens stored hashed (email_verifications, password_resets). The raw value only travels in the email link.
const crypto = require('crypto');
const { Op } = require('sequelize');
const AppError = require('./AppError');

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

const create = async (Model, userId, ttlHours) => {
  const raw = crypto.randomBytes(32).toString('base64url');
  await Model.create({ userId, tokenHash: sha256(raw), expiresAt: new Date(Date.now() + ttlHours * 3600_000) });
  return raw;
};

// Returns the userId, or throws if the token is unknown, expired or already used.
// The UPDATE ... WHERE used_at IS NULL makes two simultaneous clicks race safely: only one wins.
const consume = async (Model, raw) => {
  const row = await Model.findOne({ where: { tokenHash: sha256(raw), usedAt: null, expiresAt: { [Op.gt]: new Date() } } });
  if (!row) throw AppError.badRequest('Invalid or expired token');
  const [won] = await Model.update({ usedAt: new Date() }, { where: { id: row.id, usedAt: null } });
  if (!won) throw AppError.badRequest('Invalid or expired token');
  return row.userId;
};

module.exports = { create, consume };

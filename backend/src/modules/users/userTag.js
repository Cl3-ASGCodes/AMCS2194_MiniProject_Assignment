const { z } = require('zod');
const { User, sequelize } = require('../../db/models');
const AppError = require('../../utils/AppError');

// A "user tag" is the public @username handle. Entry surfaces (URLs, query
// params, POST bodies) accept a tag — `@aria`, `aria`, or the reserved
// `self`/`me` alias — and, for backwards compatibility, a legacy numeric ID.
// Internal foreign keys stay numeric; this resolver is the one place that
// translates a tag to the numeric user id.

const normalizeUserTag = (value) => {
  if (typeof value !== 'string') return value;
  return value.trim().replace(/^@+/, '').trim();
};

const isSelfTag = (value) => {
  if (typeof value !== 'string') return false;
  const tag = normalizeUserTag(value).toLowerCase();
  return tag === 'self' || tag === 'me';
};

// Zod schemas: query/path values arrive as strings; body values may be numbers.
const tagQuery = z.string().trim().min(1).max(51);
const tagOrId = z.union([
  z.number().int().positive(),
  z.string().trim().min(1).max(51),
]);

const findByTag = async (value) => {
  const tag = normalizeUserTag(String(value));
  return User.findOne({
    where: sequelize.where(sequelize.fn('lower', sequelize.col('username')), tag.toLowerCase()),
    attributes: ['id', 'username'],
  });
};

const resolveUserId = async (value, currentUserId = null) => {
  if (value == null || value === '') return undefined;
  if (typeof value === 'number') {
    if (!Number.isInteger(value) || value <= 0) throw AppError.badRequest('Invalid user tag');
    return value;
  }
  const tag = normalizeUserTag(String(value));
  if (!tag) return undefined;
  if (isSelfTag(tag)) {
    if (currentUserId != null && currentUserId !== '') return Number(currentUserId);
    throw AppError.unauthorized('Sign in to use @self');
  }
  if (/^\d+$/.test(tag)) {
    const id = Number(tag);
    if (id > 0) return id;
    throw AppError.badRequest('Invalid user tag');
  }
  const user = await findByTag(tag);
  if (!user) throw AppError.notFound('User not found');
  return Number(user.id);
};

const resolveUser = async (value, currentUserId = null) => {
  const id = await resolveUserId(value, currentUserId);
  if (id == null) return null;
  const user = await User.findOne({
    where: isSelfTag(String(value)) || /^\d+$/.test(normalizeUserTag(String(value ?? '')))
      ? { id }
      : sequelize.where(sequelize.fn('lower', sequelize.col('username')), normalizeUserTag(String(value)).toLowerCase()),
    attributes: ['id', 'username'],
  });
  return user || null;
};

// Picks the first present value among `keys` in `source`, resolves it to a
// numeric id, and writes it back under `targetKey` (also returns the id).
const resolveTagParam = async (source, keys, currentUserId = null, targetKey = null) => {
  const key = keys.find((k) => source && source[k] !== undefined && source[k] !== '');
  if (!key) return undefined;
  const id = await resolveUserId(source[key], currentUserId);
  if (targetKey && source) source[targetKey] = id;
  return id;
};

module.exports = {
  normalizeUserTag,
  isSelfTag,
  tagQuery,
  tagOrId,
  resolveUserId,
  resolveUser,
  resolveTagParam,
};

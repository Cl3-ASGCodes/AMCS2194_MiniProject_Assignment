const { Op } = require('sequelize');
const { AdPost } = require('../../db/models');
const { paginate } = require('../../db/helpers');
const AppError = require('../../utils/AppError');
const sanitize = require('../../utils/sanitize');
const cache = require('../../services/cache');

const cleanMediaUrl = (value) => {
  if (value == null || value === '') return null;
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('bad protocol');
  } catch (_) {
    throw AppError.badRequest('mediaUrl must be an http(s) URL');
  }
  return value;
};

const invalidateAds = async () => {
  try {
    const keys = await cache.redis.keys('http:*:*ads/active*');
    if (keys.length) await cache.del(...keys);
  } catch (_) { /* cache is best-effort */ }
};

const create = async (adminId, input) => {
  const ad = await AdPost.create({
    adminId,
    adTitle: sanitize.plain(input.adTitle, 255),
    adContent: input.adContent ? sanitize.plain(input.adContent, 5000) : null,
    mediaUrl: cleanMediaUrl(input.mediaUrl),
    targetAudience: input.targetAudience ? sanitize.plain(input.targetAudience, 255) : null,
    frequency: input.frequency,
    status: input.status,
    startDate: input.startDate ? new Date(input.startDate) : null,
    endDate: input.endDate ? new Date(input.endDate) : null,
  });
  await invalidateAds();
  return ad;
};

const list = (query, page) => {
  const where = {};
  if (query.status) where.status = query.status;
  if (query.q) {
    where[Op.or] = [
      { adTitle: { [Op.like]: `%${query.q}%` } },
      { adContent: { [Op.like]: `%${query.q}%` } },
    ];
  }
  if (query.targetAudience) where.targetAudience = { [Op.like]: `%${query.targetAudience}%` };
  const dates = [];
  if (query.from) dates.push({ [Op.or]: [{ endDate: null }, { endDate: { [Op.gte]: new Date(query.from) } }] });
  if (query.to) dates.push({ [Op.or]: [{ startDate: null }, { startDate: { [Op.lte]: new Date(query.to) } }] });
  if (dates.length) where[Op.and] = dates;
  return paginate(AdPost, { where }, page);
};

const find = async (id) => {
  const ad = await AdPost.findByPk(id);
  if (!ad) throw AppError.notFound('Ad not found');
  return ad;
};

const update = async (id, input) => {
  const ad = await find(id);
  const start = 'startDate' in input ? (input.startDate ? new Date(input.startDate) : null) : ad.startDate;
  const end = 'endDate' in input ? (input.endDate ? new Date(input.endDate) : null) : ad.endDate;
  if (start && end && end <= start) throw AppError.badRequest('end_date must be after start_date');
  const patch = {};
  for (const key of ['adTitle', 'adContent', 'mediaUrl', 'targetAudience', 'frequency', 'status']) {
    if (!(key in input)) continue;
    patch[key] = key === 'mediaUrl'
      ? cleanMediaUrl(input[key])
      : ['adTitle', 'adContent', 'targetAudience'].includes(key) && input[key] !== null
        ? sanitize.plain(input[key], key === 'adTitle' || key === 'targetAudience' ? 255 : 5000)
        : input[key];
  }
  if ('startDate' in input) patch.startDate = start;
  if ('endDate' in input) patch.endDate = end;
  const updated = await ad.update(patch);
  await invalidateAds();
  return updated;
};

const remove = async (id) => {
  const ad = await find(id);
  await ad.destroy();
  await invalidateAds();
  return { deleted: true };
};

const expireEnded = async () => {
  const [count] = await AdPost.update({ status: 'ended' }, { where: { status: 'active', endDate: { [Op.lt]: new Date() } } });
  if (count) await invalidateAds();
  return count;
};

const active = async () => {
  await expireEnded();
  const now = new Date();
  const rows = await AdPost.findAll({
    where: {
      status: 'active',
      [Op.and]: [
        { [Op.or]: [{ startDate: null }, { startDate: { [Op.lte]: now } }] },
        { [Op.or]: [{ endDate: null }, { endDate: { [Op.gte]: now } }] },
      ],
    },
    order: [['id', 'ASC']],
  });
  return rows.map((a) => a.toJSON());
};

module.exports = { create, list, find, get: find, update, remove, active, expireEnded };

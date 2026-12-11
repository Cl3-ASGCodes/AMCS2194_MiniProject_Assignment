const { Artwork, User } = require('../../db/models');
const { paginate } = require('../../db/helpers');
const { searchModel } = require('../../db/search');
const storage = require('../../services/storage');
const { Op } = require('sequelize');
const { resolveUserId } = require('../users/userTag');

const serialize = async (row) => {
  const art = row.toJSON ? row.toJSON() : { ...row };
  const [mediaUrl, creatorAvatar] = await Promise.all([
    storage.urlFor(art.mediaUrl),
    art.creator ? storage.urlFor(art.creator.avatarUrl) : null,
  ]);
  return {
    ...art,
    mediaUrl: mediaUrl || null,
    creator: art.creator ? { ...art.creator, avatarUrl: creatorAvatar } : art.creator,
  };
};

const serializeMany = (rows) => Promise.all(rows.map(serialize));

exports.create = async (user, data) => {
  const artwork = await Artwork.create({
    ...data,
    creatorId: user.id,
  });
  return serialize(artwork);
};

exports.list = async (filters, page, user) => {
  const where = {};
  const include = [{ model: User, as: 'creator', attributes: ['id', 'username', 'displayName', 'avatarUrl'] }];

  const creatorParam = filters.creator ?? filters.creatorId;
  const creatorId = creatorParam !== undefined ? await resolveUserId(creatorParam, user?.id) : undefined;
  if (creatorId) {
    where.creatorId = creatorId;
  }

  // Owner listing their own artworks sees every visibility (like contents
  // ownList); everyone else only ever sees public rows.
  const ownList = user && creatorId && String(creatorId) === String(user.id);
  if (!ownList) where.visibility = 'public';

  if (filters.tags) {
    where.tags = { [Op.like]: `%${filters.tags}%` };
  }

  // If there's a search query, use the searchModel helper (requires a FULLTEXT index on title, description)
  const result = filters.q
    ? await searchModel(Artwork, {
      q: filters.q,
      columns: ['title', 'description'],
      where,
      include,
      attributes: { exclude: ['creator_id'] }, // optional cleanup
    }, page)
    : await paginate(Artwork, { where, include }, page);

  return { ...result, rows: await serializeMany(result.rows) };
};

exports.getById = async (id) => {
  const artwork = await Artwork.findByPk(id, {
    include: [{ model: User, as: 'creator', attributes: ['id', 'username', 'displayName', 'avatarUrl'] }],
  });
  if (!artwork) {
    const err = new Error('Artwork not found');
    err.status = 404;
    throw err;
  }
  return serialize(artwork);
};

exports.update = async (id, userId, data) => {
  const artwork = await Artwork.findByPk(id);
  if (!artwork) {
    const err = new Error('Artwork not found');
    err.status = 404;
    throw err;
  }
  if (String(artwork.creatorId) !== String(userId)) {
    const err = new Error('Unauthorized to edit this artwork');
    err.status = 403;
    throw err;
  }
  const patch = { ...data };
  // Clients editing an artwork may resubmit the serializer's signed media URL
  // instead of the stored key. Never persist that (it expires): keep the
  // stored value when the incoming URL merely wraps it.
  if (
    patch.mediaUrl
    && artwork.mediaUrl
    && !/^https?:\/\//.test(artwork.mediaUrl)
    && patch.mediaUrl.includes(artwork.mediaUrl)
  ) delete patch.mediaUrl;
  return serialize(await artwork.update(patch));
};

exports.remove = async (id, userId, userRole) => {
  const artwork = await Artwork.findByPk(id);
  if (!artwork) {
    const err = new Error('Artwork not found');
    err.status = 404;
    throw err;
  }
  // Allow if owner OR if user is an admin/moderator
  if (String(artwork.creatorId) !== String(userId) && !['admin', 'moderator'].includes(userRole)) {
    const err = new Error('Unauthorized to delete this artwork');
    err.status = 403;
    throw err;
  }
  await artwork.destroy();
};

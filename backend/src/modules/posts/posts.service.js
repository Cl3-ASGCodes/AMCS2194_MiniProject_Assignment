const { QueryTypes } = require('sequelize');
const { FeedPost, sequelize } = require('../../db/models');
const { paginate } = require('../../db/helpers');
const AppError = require('../../utils/AppError');
const sanitize = require('../../utils/sanitize');
const moderation = require('../../services/moderation');
const { assertOwnerOrRole } = require('../../utils/ownership');

const exists = async (table, column, id) => {
  if (!id) return;
  const rows = await sequelize.query(`SELECT ${column} AS id FROM ${table} WHERE ${column} = ?`, {
    replacements: [id], type: QueryTypes.SELECT,
  });
  if (!rows.length) throw AppError.badRequest(`${column} does not exist`);
};

const create = async (authorId, input) => {
  const contentId = input.contentId || input.content_id;
  const artworkId = input.artworkId || input.artwork_id;
  await exists('contents', 'content_id', contentId);
  await exists('artwork_posts', 'artwork_id', artworkId);
  const text = sanitize.plain(input.postContent, 500);
  await moderation.assertCleanText(text);
  return FeedPost.create({
    authorId, postContent: text, mediaUrl: input.mediaUrl || null,
    contentId: contentId || null, artworkId: artworkId || null,
  });
};

const find = async (id) => {
  const post = await FeedPost.findByPk(id);
  if (!post) throw AppError.notFound('Post not found');
  return post;
};

const list = (query, page) => paginate(FeedPost, {
  where: query.authorId ? { authorId: query.authorId } : {},
}, page);

const update = async (id, user, input) => {
  const post = await find(id);
  assertOwnerOrRole(post, user, { ownerField: 'authorId' });
  const patch = {};
  if ('postContent' in input) {
    patch.postContent = sanitize.plain(input.postContent, 500);
    await moderation.assertCleanText(patch.postContent);
  }
  if ('mediaUrl' in input) patch.mediaUrl = input.mediaUrl;
  return post.update(patch);
};

const remove = async (id, user) => {
  const post = await find(id);
  assertOwnerOrRole(post, user, { ownerField: 'authorId' });
  await post.destroy();
  return { deleted: true };
};

module.exports = { create, find, list, update, remove };

const { Op } = require('sequelize');
const { ForumCategory, ForumThread } = require('../../db/models');
const { paginate } = require('../../db/helpers');
const AppError = require('../../utils/AppError');
const sanitize = require('../../utils/sanitize');
const moderation = require('../../services/moderation');
const audit = require('../../services/audit');
const { assertOwnerOrRole, isOwner } = require('../../utils/ownership');

const createCategory = (input) => ForumCategory.create({
  categoryName: sanitize.plain(input.categoryName, 100),
  description: input.description ? sanitize.plain(input.description, 2000) : null,
});

const listCategories = (page) => paginate(ForumCategory, { where: {} }, page);

const createThread = async (creatorId, input) => {
  const categoryId = input.categoryId;
  if (!await ForumCategory.findByPk(categoryId)) throw AppError.notFound('Category not found');
  const title = sanitize.plain(input.title, 255);
  const body = sanitize.rich(input.threadBody, 20000);
  await moderation.assertCleanText(body.replace(/<[^>]*>/g, ' '));
  return ForumThread.create({ categoryId, creatorId, title, threadBody: body });
};

const listThreads = (query, page) => {
  const categoryId = query.category_id || query.categoryId;
  const where = {
    ...(categoryId && { categoryId }),
    ...(query.q && { title: { [Op.like]: `%${query.q}%` } }),
  };
  return paginate(ForumThread, { where }, page);
};

const findThread = async (id) => {
  const thread = await ForumThread.findByPk(id);
  if (!thread) throw AppError.notFound('Thread not found');
  return thread;
};

const updateThread = async (id, user, input) => {
  const thread = await findThread(id);
  assertOwnerOrRole(thread, user, { ownerField: 'creatorId' });
  const patch = {};
  if ('title' in input) patch.title = sanitize.plain(input.title, 255);
  if ('threadBody' in input) {
    patch.threadBody = sanitize.rich(input.threadBody, 20000);
    await moderation.assertCleanText(patch.threadBody.replace(/<[^>]*>/g, ' '));
  }
  if ('categoryId' in input) {
    if (!await ForumCategory.findByPk(input.categoryId)) throw AppError.notFound('Category not found');
    patch.categoryId = input.categoryId;
  }
  return thread.update(patch);
};

const removeThread = async (id, user, req) => {
  const thread = await findThread(id);
  assertOwnerOrRole(thread, user, { ownerField: 'creatorId' });
  if (!isOwner(thread, user, 'creatorId')) audit.record(req, 'forum.thread.delete', 'forum_thread', id);
  await thread.destroy();
  return { deleted: true };
};

module.exports = {
  createCategory, listCategories, createThread, listThreads, findThread, updateThread, removeThread,
};

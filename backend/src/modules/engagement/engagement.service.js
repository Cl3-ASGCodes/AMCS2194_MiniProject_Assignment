const {
  FeedPost, ForumThread, Comment, Like, Follow, Share, ForumReply, User,
} = require('../../db/models');
const { withTransaction, paginate } = require('../../db/helpers');
const AppError = require('../../utils/AppError');
const sanitize = require('../../utils/sanitize');
const moderation = require('../../services/moderation');
const { notify } = require('../../services/notify');
const audit = require('../../services/audit');
const cache = require('../../services/cache');
const access = require('../access/access.service');
const { authorMap } = require('../users/users.serializer');

const TARGET_TYPES = ['feed_post', 'comment', 'forum_thread', 'forum_reply'];

const targetModel = (targetType) => ({
  feed_post: FeedPost,
  comment: Comment,
  forum_thread: ForumThread,
  forum_reply: ForumReply,
}[targetType]);

const resolveTarget = async (targetType, targetId, transaction) => {
  if (!TARGET_TYPES.includes(targetType)) throw AppError.badRequest('Unsupported targetType');
  const id = Number(targetId);
  if (!Number.isSafeInteger(id) || id <= 0) throw AppError.badRequest('Invalid targetId');
  const Model = targetModel(targetType);
  const row = await Model.findByPk(id, { transaction });
  if (!row) throw AppError.notFound('Target not found');
  return { row, ownerId: row.authorId ?? row.userId ?? row.creatorId ?? null };
};

const notifyOwner = async (ownerId, actorId, type, payload) => {
  if (!ownerId || access.sameId(ownerId, actorId)) return;
  try { await notify(ownerId, type, payload); } catch (error) { void error; }
};

const invalidateFeed = async (targetType) => {
  if (targetType === 'feed_post') await cache.invalidateContentCache();
};

const serializeComment = async (comment, viewerId, authors = null) => {
  const map = authors || await authorMap([{ authorId: comment.userId }]);
  const result = {
    id: comment.id,
    targetType: comment.targetType,
    targetId: comment.targetId,
    parentId: comment.parentId,
    body: comment.body,
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
    author: map.get(String(comment.userId)) || null,
  };
  const counts = await countsFor('comment', [comment.id], viewerId);
  Object.assign(result, counts.get(String(comment.id)) || { likeCount: 0, commentCount: 0, shareCount: 0 });
  if (viewerId) result.likedByMe = (await likedByMe('comment', [comment.id], viewerId)).has(String(comment.id));
  return result;
};

const listComments = async (targetType, targetId, page, viewerId = null) => {
  await resolveTarget(targetType, targetId);
  const { rows, meta } = await paginate(Comment, {
    where: { targetType, targetId: Number(targetId) },
  }, page);
  const authors = await authorMap(rows.map((row) => ({ authorId: row.userId })));
  const data = [];
  for (const row of rows) data.push(await serializeComment(row, viewerId, authors));
  return { data, meta };
};

const createComment = async (userId, input, req = null) => withTransaction(async (transaction) => {
  const target = await resolveTarget(input.targetType, input.targetId, transaction);
  let parentId = null;
  if (input.parentId != null) {
    const parent = await Comment.findByPk(input.parentId, { transaction });
    if (!parent || String(parent.targetType) !== String(input.targetType) || String(parent.targetId) !== String(input.targetId)) {
      throw AppError.badRequest('parentId must refer to a comment on the same target');
    }
    if (parent.parentId) throw AppError.badRequest('Replies are limited to one level');
    parentId = parent.id;
  }
  const body = sanitize.plain(input.body, 5000);
  if (!body) throw AppError.badRequest('body is required');
  await moderation.assertCleanText(body);
  const comment = await Comment.create({
    userId, targetType: input.targetType, targetId: Number(input.targetId), parentId, body,
  }, { transaction });
  await notifyOwner(target.ownerId, userId, 'comment.new', {
    commentId: comment.id, targetType: input.targetType, targetId: Number(input.targetId), actorId: userId,
  });
  audit.record(req, 'comment.create', input.targetType, input.targetId, { commentId: comment.id });
  await invalidateFeed(input.targetType);
  return comment;
});

const deleteComment = async (id, userId, actor, req = null) => {
  const comment = await Comment.findByPk(id);
  if (!comment) throw AppError.notFound('Comment not found');
  if (!access.sameId(comment.userId, userId) && !access.isAdmin(actor)) throw AppError.forbidden();
  await comment.destroy();
  audit.record(req, 'comment.delete', comment.targetType, comment.targetId, { commentId: comment.id });
  await invalidateFeed(comment.targetType);
  return { deleted: true };
};

const like = async (userId, input) => withTransaction(async (transaction) => {
  const target = await resolveTarget(input.targetType, input.targetId, transaction);
  const targetId = Number(input.targetId);
  let row = await Like.findOne({ where: { userId, targetType: input.targetType, targetId }, transaction });
  let created = false;
  if (!row) {
    try {
      row = await Like.create({ userId, targetType: input.targetType, targetId }, { transaction });
      created = true;
    } catch (e) {
      if (e.name !== 'SequelizeUniqueConstraintError') throw e;
      row = await Like.findOne({ where: { userId, targetType: input.targetType, targetId }, transaction });
    }
  }
  const likeCount = await Like.count({ where: { targetType: input.targetType, targetId }, transaction });
  if (created) await notifyOwner(target.ownerId, userId, 'like.new', { targetType: input.targetType, targetId, actorId: userId });
  await invalidateFeed(input.targetType);
  return { liked: true, likeId: row?.id, likeCount };
});

const unlike = async (userId, input) => withTransaction(async (transaction) => {
  await resolveTarget(input.targetType, input.targetId, transaction);
  const targetId = Number(input.targetId);
  await Like.destroy({ where: { userId, targetType: input.targetType, targetId }, transaction });
  const likeCount = await Like.count({ where: { targetType: input.targetType, targetId }, transaction });
  await invalidateFeed(input.targetType);
  return { liked: false, likeCount };
});

const follow = async (userId, targetUserId) => withTransaction(async (transaction) => {
  const targetId = Number(targetUserId);
  if (access.sameId(userId, targetId)) throw AppError.badRequest('You cannot follow yourself');
  const target = await User.findByPk(targetId, { transaction });
  if (!target) throw AppError.notFound('User not found');
  let row = await Follow.findOne({ where: { followerId: userId, followingId: targetId }, transaction });
  let created = false;
  if (!row) {
    try {
      row = await Follow.create({ followerId: userId, followingId: targetId }, { transaction });
      created = true;
    } catch (e) {
      if (e.name !== 'SequelizeUniqueConstraintError') throw e;
      row = await Follow.findOne({ where: { followerId: userId, followingId: targetId }, transaction });
    }
  }
  if (created) await notifyOwner(targetId, userId, 'follow.new', { actorId: userId });
  await cache.invalidateContentCache();
  return { following: true, followerId: userId, followingId: targetId, followId: row?.id };
});

const unfollow = async (userId, targetUserId) => withTransaction(async (transaction) => {
  const targetId = Number(targetUserId);
  if (access.sameId(userId, targetId)) throw AppError.badRequest('You cannot follow yourself');
  const target = await User.findByPk(targetId, { transaction });
  if (!target) throw AppError.notFound('User not found');
  await Follow.destroy({ where: { followerId: userId, followingId: targetId }, transaction });
  await cache.invalidateContentCache();
  return { following: false, followerId: userId, followingId: targetId };
});

const share = async (userId, postId, input, req = null) => withTransaction(async (transaction) => {
  const post = await FeedPost.findByPk(postId, { transaction });
  if (!post) throw AppError.notFound('Post not found');
  const comment = input.comment == null ? null : sanitize.plain(input.comment, 500) || null;
  if (comment) await moderation.assertCleanText(comment);
  const row = await Share.create({ userId, postId: Number(postId), comment }, { transaction });
  const shareCount = await Share.count({ where: { postId: Number(postId) }, transaction });
  await notifyOwner(post.authorId, userId, 'post.shared', { postId: Number(postId), shareId: row.id, actorId: userId });
  audit.record(req, 'post.share', 'feed_post', postId, { shareId: row.id });
  await cache.invalidateContentCache();
  return {
    id: row.id,
    postId: row.postId,
    userId: row.userId,
    comment: row.comment,
    createdAt: row.createdAt,
    shareCount,
  };
});

const countsFor = async (targetType, ids) => {
  const keys = [...new Set((ids || []).filter((id) => id != null).map(String))];
  const result = new Map(keys.map((key) => [key, { likeCount: 0, commentCount: 0, shareCount: 0 }]));
  if (!keys.length) return result;
  const where = { targetType, targetId: keys };
  const [likes, comments, shares] = await Promise.all([
    Like.count({ where, group: ['targetId'] }),
    Comment.count({ where, group: ['targetId'] }),
    targetType === 'feed_post' ? Share.count({ where: { postId: keys }, group: ['postId'] }) : [],
  ]);
  for (const row of likes) {
    const entry = result.get(String(row.targetId));
    if (entry) entry.likeCount = Number(row.count);
  }
  for (const row of comments) {
    const entry = result.get(String(row.targetId));
    if (entry) entry.commentCount = Number(row.count);
  }
  for (const row of shares) {
    const entry = result.get(String(row.postId));
    if (entry) entry.shareCount = Number(row.count);
  }
  return result;
};

const likedByMe = async (targetType, ids, userId) => {
  if (!userId || !(ids || []).length) return new Set();
  const rows = await Like.findAll({
    where: { userId, targetType, targetId: [...new Set(ids.map(String))] },
    attributes: ['targetId'],
  });
  return new Set(rows.map((row) => String(row.targetId)));
};

const followingAuthors = async (authorIds, userId) => {
  if (!userId || !(authorIds || []).length) return new Set();
  const rows = await Follow.findAll({
    where: { followerId: userId, followingId: [...new Set(authorIds.map(String))] },
    attributes: ['followingId'],
  });
  return new Set(rows.map((row) => String(row.followingId)));
};

const listReplies = async (threadId, page, viewerId = null) => {
  const { rows, meta } = await paginate(ForumReply, { where: { threadId: Number(threadId) } }, page);
  const authors = await authorMap(rows.map((row) => ({ authorId: row.userId })));
  const likes = await likedByMe('forum_reply', rows.map((row) => row.id), viewerId);
  const data = await Promise.all(rows.map(async (row) => ({
    id: row.id,
    threadId: row.threadId,
    parentId: row.parentId || null,
    body: row.body,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    author: authors.get(String(row.userId)) || null,
    likeCount: (await countsFor('forum_reply', [row.id], viewerId)).get(String(row.id))?.likeCount || 0,
    ...(viewerId && { likedByMe: likes.has(String(row.id)) }),
  })));
  return { data, meta };
};

const resolveReplyParent = async (threadId, parentId, transaction) => {
  if (parentId == null) return null;
  const parent = await ForumReply.findByPk(parentId, { transaction });
  if (!parent || String(parent.threadId) !== String(threadId) || parent.parentId != null) {
    throw AppError.badRequest('Invalid parent reply');
  }
  return parent.id;
};

const createReply = async (threadId, userId, input, req = null) => withTransaction(async (transaction) => {
  const body = sanitize.plain(input.body, 20000);
  if (!body) throw AppError.badRequest('body is required');
  await moderation.assertCleanText(body);
  const parentId = await resolveReplyParent(threadId, input.parentId, transaction);
  const reply = await ForumReply.create({ threadId: Number(threadId), userId, parentId, body }, { transaction });
  const thread = await ForumThread.findByPk(threadId, { transaction });
  await notifyOwner(thread?.creatorId, userId, 'forum.reply.new', {
    threadId: Number(threadId), replyId: reply.id, actorId: userId,
  });
  audit.record(req, 'forum.reply.create', 'forum_thread', threadId, { replyId: reply.id });
  return reply;
});

const deleteReply = async (reply, req = null) => {
  const payload = { threadId: reply.threadId, replyId: reply.id };
  await reply.destroy();
  audit.record(req, 'forum.reply.delete', 'forum_thread', reply.threadId, payload);
  return { deleted: true };
};

const serializeReply = async (reply, viewerId = null) => {
  const authors = await authorMap([{ authorId: reply.userId }]);
  const counts = await countsFor('forum_reply', [reply.id], viewerId);
  return {
    id: reply.id,
    threadId: reply.threadId,
    parentId: reply.parentId || null,
    body: reply.body,
    createdAt: reply.createdAt,
    updatedAt: reply.updatedAt,
    author: authors.get(String(reply.userId)) || null,
    ...(counts.get(String(reply.id)) || { likeCount: 0, commentCount: 0, shareCount: 0 }),
    ...(viewerId && { likedByMe: (await likedByMe('forum_reply', [reply.id], viewerId)).has(String(reply.id)) }),
  };
};

module.exports = {
  TARGET_TYPES,
  resolveTarget,
  listComments,
  createComment,
  deleteComment,
  serializeComment,
  like,
  unlike,
  follow,
  unfollow,
  share,
  countsFor,
  likedByMe,
  followingAuthors,
  listReplies,
  createReply,
  deleteReply,
  serializeReply,
};

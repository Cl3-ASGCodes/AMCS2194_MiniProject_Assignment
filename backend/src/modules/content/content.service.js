const { Op } = require('sequelize');
const {
  Content, Chapter, ChapterPage, User, sequelize, Follow, SubscriptionTier, UserSubscription, Tag, Tagging,
} = require('../../db/models');
const storage = require('../../services/storage');
const audit = require('../../services/audit');
const sanitize = require('../../utils/sanitize');
const AppError = require('../../utils/AppError');
const logger = require('../../utils/logger');
const uploads = require('../uploads/uploads.service');

async function loadOwnedOrAdmin(contentId, actor) {
  const content = await Content.findByPk(contentId);
  if (!content) throw AppError.notFound('Content not found');
  const isOwner = content.creatorId === actor.id;
  const isAdmin = actor.role === 'admin' || actor.role === 'moderator';
  if (!isOwner && !isAdmin) throw AppError.forbidden();
  return content;
}

async function assertCanRead(content, user) {
  if (content.status !== 'published') {
    const isStaff = user && (user.role === 'admin' || user.role === 'moderator');
    if (!isStaff) throw AppError.notFound('Content not found');
  }
  if (content.isMature && !user) throw AppError.unauthorized('Sign in to view mature content');
}

/* ---------- CREATE ---------- */
exports.createContent = async (req, actor, body) => {
  if (body.coverKey) await uploads.assertOwnedKey({ id: actor.id }, body.coverKey, 'cover');

  const content = await Content.create({
    creatorId: actor.id,
    title: sanitize.plain(body.title, 255),
    description: body.description ? sanitize.plain(body.description, 5000) : null,
    contentType: body.contentType,
    coverImage: body.coverKey || null,
    status: body.status || 'draft',
    isMature: body.isMature ?? false,
  });

  await audit.record(req, 'content.create', 'content', content.id);
  return content;
};

exports.addChapter = async (req, actor, contentId, body) => {
  const content = await loadOwnedOrAdmin(contentId, actor);

  if (body.mediaKey) await uploads.assertOwnedKey({ id: actor.id }, body.mediaKey, 'page');
  for (const p of body.pages || []) await uploads.assertOwnedKey({ id: actor.id }, p.key, 'page');

  const chapter = await Chapter.create({
    contentId: content.id,
    chapterNumber: body.chapterNumber,
    title: body.title ? sanitize.plain(body.title, 255) : null,
    contentBody: body.contentBody ?? null,
    mediaUrl: body.mediaKey || null,
    publishedAt: body.publishedAt
      ? new Date(body.publishedAt)
      : (content.status === 'published' ? new Date() : null),
  });

  if (body.pages?.length) {
    await ChapterPage.bulkCreate(body.pages.map((p, i) => ({
      chapterId: chapter.id,
      pageNumber: i + 1,
      mediaUrl: p.key,
      width: p.width ?? null,
      height: p.height ?? null,
    })));
  }

  await audit.record(req, 'content.chapter.create', 'chapter', chapter.id);
  return chapter;
};

/* ---------- READ ---------- */
// One grouped count per list page instead of one query per row.
async function attachChapterCounts(rows) {
  const ids = rows.map((row) => row.id);
  if (!ids.length) return rows;

  const counts = await Chapter.findAll({
    attributes: [
      [sequelize.col('content_id'), 'contentId'],
      [sequelize.fn('COUNT', sequelize.col('chapter_id')), 'count'],
    ],
    where: { contentId: { [Op.in]: ids } },
    group: [sequelize.col('content_id')],
    raw: true,
  });
  const byContent = new Map(counts.map((row) => [String(row.contentId), Number(row.count) || 0]));
  rows.forEach((row) => row.setDataValue('chapterCount', byContent.get(String(row.id)) || 0));
  return rows;
}

// Associated tags (polymorphic taggings) — one query per page of results.
async function attachTags(rows) {
  const ids = rows.map((row) => row.id);
  if (!ids.length) return rows;

  const taggings = await Tagging.findAll({
    where: { taggableType: 'content', taggableId: { [Op.in]: ids } },
    include: [{ model: Tag, attributes: ['id', 'name', 'slug'] }],
    order: [[Tag, 'name', 'ASC']],
  });

  const byContent = new Map(ids.map((id) => [String(id), []]));
  taggings.forEach((tagging) => {
    const tag = tagging.Tag;
    if (!tag) return;
    const list = byContent.get(String(tagging.taggableId));
    if (list) list.push({ id: tag.id, name: tag.name, slug: tag.slug });
  });
  rows.forEach((row) => row.setDataValue('tags', byContent.get(String(row.id)) || []));
  return rows;
}

async function contentPage(where, query) {
  const limit = Math.min(query.limit || 20, 50);
  const page = Math.max(query.page || 1, 1);

  const { rows, count } = await Content.findAndCountAll({
    where,
    include: [{
      model: User,
      as: 'creator',
      attributes: ['id', 'username', 'displayName', 'avatarUrl'],
    }],
    order: [['updated_at', 'DESC']],
    limit,
    offset: (page - 1) * limit,
    distinct: true,
  });

  await Promise.all([attachChapterCounts(rows), attachTags(rows)]);
  return { rows, count, page, limit };
}

const applyFilters = (query) => {
  const where = {};
  if (query.type) where.contentType = query.type;
  if (query.q) where.title = { [Op.like]: `%${query.q}%` };
  return where;
};

exports.listContent = async (query, user) => {
  const where = applyFilters(query);
  if (query.status) {
    where.status = query.status;
  } else if (!user || (user.role !== 'admin' && user.role !== 'moderator')) {
    where.status = 'published';
  }
  return contentPage(where, query);
};

// Published content from creators the user actively supports: paid subscriptions
// (active, or cancelled but still inside the paid period) plus followed creators.
exports.listLibrary = async (query, user) => {
  const now = new Date();
  const [subscriptions, follows] = await Promise.all([
    UserSubscription.findAll({
      where: {
        userId: user.id,
        [Op.or]: [
          { status: 'active' },
          { status: 'cancelled', endDate: { [Op.gt]: now } },
        ],
      },
      attributes: ['tierId'],
      raw: true,
    }),
    Follow.findAll({
      where: { followerId: user.id },
      attributes: ['followingId'],
      raw: true,
    }),
  ]);

  const creatorIds = new Set(follows.map((row) => String(row.followingId)));
  const tierIds = [...new Set(subscriptions.map((row) => row.tierId).filter(Boolean))];
  if (tierIds.length) {
    const tiers = await SubscriptionTier.findAll({
      where: { id: { [Op.in]: tierIds } },
      attributes: ['creatorId'],
      raw: true,
    });
    tiers.forEach((tier) => creatorIds.add(String(tier.creatorId)));
  }

  const limit = Math.min(query.limit || 20, 50);
  const page = Math.max(query.page || 1, 1);
  if (!creatorIds.size) return { rows: [], count: 0, page, limit };

  const where = {
    ...applyFilters(query),
    status: 'published',
    creatorId: { [Op.in]: [...creatorIds] },
  };
  return contentPage(where, query);
};

exports.getMetadata = async (contentId, user) => {
  const content = await Content.findByPk(contentId);
  if (!content) throw AppError.notFound('Content not found');
  await assertCanRead(content, user);

  const chapterCount = await Chapter.count({ where: { contentId } });
  content.setDataValue('chapterCount', chapterCount);
  await attachTags([content]);
  return content;
};

exports.getTOC = async (contentId, user) => {
  const content = await Content.findByPk(contentId);
  if (!content) throw AppError.notFound('Content not found');
  await assertCanRead(content, user);

  const chapters = await Chapter.findAll({
    where: { contentId },
    attributes: ['id', 'chapterNumber', 'title', 'publishedAt'],
    order: [['chapter_number', 'ASC']],
  });

  await attachTags([content]);
  return { content, chapters };
};

exports.getChapter = async (contentId, chapterNumber, user) => {
  const content = await Content.findByPk(contentId);
  if (!content) throw AppError.notFound('Content not found');
  await assertCanRead(content, user);

  const chapter = await Chapter.findOne({
    where: { contentId, chapterNumber },
    include: [{ model: ChapterPage, as: 'pages', attributes: ['pageNumber', 'mediaUrl', 'width', 'height'] }],
  });
  if (!chapter) throw AppError.notFound('Chapter not found');

  const prev = await Chapter.findOne({
    where: { contentId, chapterNumber: { [Op.lt]: chapterNumber } },
    order: [['chapter_number', 'DESC']],
    attributes: ['chapterNumber'],
  });
  const next = await Chapter.findOne({
    where: { contentId, chapterNumber: { [Op.gt]: chapterNumber } },
    order: [['chapter_number', 'ASC']],
    attributes: ['chapterNumber'],
  });

  return { chapter, prev: prev?.chapterNumber ?? null, next: next?.chapterNumber ?? null };
};

/* ---------- UPDATE ---------- */
exports.updateContent = async (req, actor, contentId, body) => {
  const content = await loadOwnedOrAdmin(contentId, actor);

  const patch = {};
  if ('title' in body) patch.title = sanitize.plain(body.title, 255);
  if ('description' in body) patch.description = body.description === null ? null : sanitize.plain(body.description, 5000);
  if ('contentType' in body) patch.contentType = body.contentType;
  if ('isMature' in body) patch.isMature = body.isMature;
  if ('status' in body) patch.status = body.status;

  if ('coverKey' in body) {
    if (body.coverKey) await uploads.assertOwnedKey({ id: actor.id }, body.coverKey, 'cover');
    if (content.coverImage && content.coverImage !== body.coverKey) {
      storage.remove(content.coverImage).catch((e) => logger.warn('cover cleanup failed', { err: e.message }));
    }
    patch.coverImage = body.coverKey;
  }

  await content.update(patch);
  await audit.record(req, 'content.update', 'content', content.id);
  return content;
};

exports.updateChapter = async (req, actor, contentId, chapterNumber, body) => {
  await loadOwnedOrAdmin(contentId, actor);

  const chapter = await Chapter.findOne({ where: { contentId, chapterNumber } });
  if (!chapter) throw AppError.notFound('Chapter not found');

  const patch = {};
  if ('title' in body) patch.title = body.title === null ? null : sanitize.plain(body.title, 255);
  if ('contentBody' in body) patch.contentBody = body.contentBody;
  if ('publishedAt' in body) patch.publishedAt = body.publishedAt ? new Date(body.publishedAt) : null;

  if ('mediaKey' in body) {
    if (body.mediaKey) await uploads.assertOwnedKey({ id: actor.id }, body.mediaKey, 'page');
    patch.mediaUrl = body.mediaKey;
  }

  await chapter.update(patch);

  if (Array.isArray(body.pages)) {
    for (const p of body.pages) await uploads.assertOwnedKey({ id: actor.id }, p.key, 'page');
    await ChapterPage.destroy({ where: { chapterId: chapter.id } });
    if (body.pages.length) {
      await ChapterPage.bulkCreate(body.pages.map((p, i) => ({
        chapterId: chapter.id,
        pageNumber: i + 1,
        mediaUrl: p.key,
        width: p.width ?? null,
        height: p.height ?? null,
      })));
    }
  }

  await audit.record(req, 'content.chapter.update', 'chapter', chapter.id);
  return chapter;
};

/* ---------- DELETE ---------- */
exports.deleteContent = async (req, actor, contentId) => {
  const content = await loadOwnedOrAdmin(contentId, actor);

  const pages = await ChapterPage.findAll({
    include: [{ model: Chapter, as: 'chapter', where: { contentId }, attributes: [] }],
    attributes: ['mediaUrl'],
  });

  const coverKey = content.coverImage;
  await content.destroy(); // FKs cascade to chapters → chapter_pages

  if (coverKey) storage.remove(coverKey).catch((e) => logger.warn('cover cleanup failed', { err: e.message }));
  await Promise.all(
    pages.map((p) => p.mediaUrl && storage.remove(p.mediaUrl).catch((e) => logger.warn('page cleanup failed', { err: e.message })))
  );

  await audit.record(req, 'content.delete', 'content', contentId);
};

exports.deleteChapter = async (req, actor, contentId, chapterNumber) => {
  await loadOwnedOrAdmin(contentId, actor);

  const chapter = await Chapter.findOne({ where: { contentId, chapterNumber } });
  if (!chapter) throw AppError.notFound('Chapter not found');

  const pages = await ChapterPage.findAll({ where: { chapterId: chapter.id }, attributes: ['mediaUrl'] });
  await chapter.destroy();

  await Promise.all(
    pages.map((p) => p.mediaUrl && storage.remove(p.mediaUrl).catch((e) => logger.warn('page cleanup failed', { err: e.message })))
  );

  await audit.record(req, 'content.chapter.delete', 'chapter', chapter.id);
};

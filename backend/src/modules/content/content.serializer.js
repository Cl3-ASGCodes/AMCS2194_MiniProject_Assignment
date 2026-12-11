const storage = require('../../services/storage');

exports.summary = async (c) => ({
  id: c.id,
  creatorId: c.creatorId,
  title: c.title,
  description: c.description,
  contentType: c.contentType,
  coverUrl: c.coverImage ? await storage.urlFor(c.coverImage) : null,
  status: c.status,
  isMature: c.isMature,
  genres: (c.get ? c.get('genres') : c.genres) || [],
  tags: (c.get ? c.get('tags') : c.tags) || [],
  chapterCount: c.get ? c.get('chapterCount') : undefined,
  creator: c.creator ? {
    id: c.creator.id,
    username: c.creator.username,
    displayName: c.creator.displayName,
    avatarUrl: await storage.urlFor(c.creator.avatarUrl),
  } : undefined,
  createdAt: c.createdAt,
  updatedAt: c.updatedAt,
});

exports.toc = async (content, chapters) => ({
  content: await exports.summary(content),
  chapters: chapters.map((ch) => ({
    id: ch.id,
    chapterNumber: ch.chapterNumber,
    title: ch.title,
    publishedAt: ch.publishedAt,
  })),
});

exports.chapter = async (chapter, prev, next) => {
  const pages = await Promise.all(
    (chapter.pages || [])
      .slice()
      .sort((a, b) => a.pageNumber - b.pageNumber)
      .map(async (p) => ({
        pageNumber: p.pageNumber,
        mediaUrl: await storage.urlFor(p.mediaUrl),
        width: p.width,
        height: p.height,
      }))
  );

  return {
    id: chapter.id,
    contentId: chapter.contentId,
    chapterNumber: chapter.chapterNumber,
    title: chapter.title,
    contentBody: chapter.contentBody,
    mediaUrl: chapter.mediaUrl ? await storage.urlFor(chapter.mediaUrl) : null,
    pages,
    prev,
    next,
    publishedAt: chapter.publishedAt,
  };
};

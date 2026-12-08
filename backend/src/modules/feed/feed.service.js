const { Op } = require('sequelize');
const { FeedPost, FeedSuggestion, AdPost, UserSubscription, SubscriptionTier, Follow } = require('../../db/models');
const AppError = require('../../utils/AppError');
const postSerializer = require('../posts/post.serializer');

const DAY = 86_400_000;

const visibleWhere = (actor) => {
  const where = {};
  const privileged = !!actor && (
    actor.roles?.some((r) => ['admin', 'moderator', 'post_moderator'].includes(r))
  );
  if (privileged) return where;
  const scoped = (actor?.grants || [])
    .filter((g) => ['forum_moderator', 'forum_owner'].includes(g.role) && g.scopeType === 'forum_category')
    .map((g) => g.scopeId);
  where[Op.or] = [
    { moderationStatus: 'visible' },
    ...(scoped.length ? [{ forumCategoryId: { [Op.in]: scoped } }] : []),
  ];
  return where;
};

const scorePosts = async (userId, posts) => {
  const subs = await UserSubscription.findAll({ where: { userId, status: 'active' }, attributes: ['tierId'] });
  const tiers = subs.length
    ? await SubscriptionTier.findAll({ where: { id: subs.map((s) => s.tierId) }, attributes: ['id', 'creatorId'] })
    : [];
  const creatorIds = new Set(tiers.map((t) => String(t.creatorId)));
  const now = Date.now();
  return posts.map((post) => {
    const ageDays = Math.max(0, (now - new Date(post.createdAt).getTime()) / DAY);
    const recency = Math.max(0, 1 - ageDays / 30);
    const subscribed = creatorIds.has(String(post.authorId)) ? 0.5 : 0;
    return {
      userId,
      postId: post.id,
      relevanceScore: Math.min(1, Math.round((recency * 0.5 + subscribed) * 100) / 100),
      generatedAt: new Date(),
    };
  });
};

const persistScores = async (scores) => {
  if (!scores.length) return;
  await FeedSuggestion.destroy({ where: { userId: scores[0].userId, postId: scores.map((s) => s.postId) } });
  await FeedSuggestion.bulkCreate(scores);
};

const build = async (userId, page, sort, actor = null, following = false) => {
  const followingFeed = following === true || following === '1' || following === 'true';
  if (followingFeed && !userId) throw AppError.unauthorized('Sign in to view posts from people you follow');
  const now = new Date();
  const ads = await AdPost.findAll({
    where: {
      status: 'active',
      [Op.and]: [
        { [Op.or]: [{ startDate: null }, { startDate: { [Op.lte]: now } }] },
        { [Op.or]: [{ endDate: null }, { endDate: { [Op.gte]: now } }] },
      ],
    },
    order: [['id', 'ASC']], limit: 3,
  });
  const adSlots = Math.min(ads.length, Math.max(0, page.limit - 1));
  const postLimit = page.limit - adSlots;
  const postOffset = (page.page - 1) * postLimit;
  const where = visibleWhere(actor);
  if (followingFeed) {
    const follows = await Follow.findAll({ where: { followerId: userId }, attributes: ['followingId'] });
    where.authorId = follows.map((follow) => follow.followingId);
  }
  const postTotal = await FeedPost.count({ where });
  const pageAdSlots = postOffset < Math.max(postTotal, 1) ? adSlots : 0;

  let posts;
  if (sort === 'relevance' && userId) {
    const candidateLimit = Math.min(Math.max(postOffset + postLimit, page.limit * 3), 100);
    const candidates = await FeedPost.findAll({
      where,
      attributes: postSerializer.LIST_ATTRIBUTES,
      // `id` is a stable tiebreaker for posts that share the same createdAt.
      order: [['isPinned', 'DESC'], ['createdAt', 'DESC'], ['id', 'DESC']],
      limit: candidateLimit,
    });
    const scores = await scorePosts(userId, candidates);
    await persistScores(scores);
    posts = candidates
      .map((post, i) => ({ post, score: scores[i].relevanceScore }))
      .sort((a, b) => b.score - a.score
        || new Date(b.post.createdAt) - new Date(a.post.createdAt)
        || Number(b.post.id) - Number(a.post.id))
      .slice(postOffset, postOffset + postLimit)
      .map((x) => x.post);
  } else {
    posts = await FeedPost.findAll({
      where,
      attributes: postSerializer.LIST_ATTRIBUTES,
      // `id` is a stable tiebreaker so offset pagination cannot repeat rows when
      // several posts share the same createdAt timestamp.
      order: [['isPinned', 'DESC'], ...page.order, ['id', 'DESC']],
      limit: postLimit,
      offset: postOffset,
    });
  }

  const serialized = await postSerializer.serializePosts(posts, { userId, actor });
  const items = serialized.map((post) => ({ type: 'post', post }));
  ads.slice(0, pageAdSlots).forEach((ad, i) => {
    const at = Math.min((i + 1) * Math.max(1, ad.frequency), items.length);
    items.splice(at, 0, { type: 'ad', adId: ad.id, ad: ad.toJSON() });
  });

  const pageCount = postTotal > 0 ? Math.max(1, Math.ceil(postTotal / postLimit)) : (pageAdSlots > 0 ? 1 : 0);
  const total = postTotal + adSlots * pageCount;
  const hasMore = page.page * page.limit < total;
  return { items: items.slice(0, page.limit), meta: { page: page.page, limit: page.limit, total, hasMore } };
};

module.exports = { build, scorePosts };

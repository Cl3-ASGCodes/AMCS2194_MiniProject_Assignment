const { Op } = require('sequelize');
const { FeedPost, FeedSuggestion, AdPost, UserSubscription, SubscriptionTier } = require('../../db/models');

const DAY = 86_400_000;

// Score = 0.5 * recency (linear decay over 30 days) + 0.5 if the author has a tier the viewer subscribes to.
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

const build = async (userId, page, sort) => {
  let posts;
  if (sort === 'relevance' && userId) {
    const candidates = await FeedPost.findAll({
      order: [['createdAt', 'DESC']], limit: Math.min(page.limit * 3, 100),
    });
    const scores = await scorePosts(userId, candidates);
    await persistScores(scores);
    posts = candidates
      .map((post, i) => ({ post, score: scores[i].relevanceScore }))
      .sort((a, b) => b.score - a.score || new Date(b.post.createdAt) - new Date(a.post.createdAt))
      .slice(page.offset, page.offset + page.limit)
      .map((x) => x.post);
  } else {
    posts = await FeedPost.findAll({ order: page.order, limit: page.limit, offset: page.offset });
  }

  const now = new Date();
  const ads = await AdPost.findAll({
    where: { status: 'active', startDate: { [Op.lte]: now }, endDate: { [Op.gte]: now } },
    order: [['id', 'ASC']], limit: 3,
  });
  const items = posts.map((post) => ({ type: 'post', post: post.toJSON() }));
  ads.forEach((ad, i) => {
    const at = Math.min((i + 1) * Math.max(1, ad.frequency), items.length);
    items.splice(at, 0, { type: 'ad', adId: ad.id, ad: ad.toJSON() });
  });

  const total = await FeedPost.count();
  return { items, meta: { page: page.page, limit: page.limit, total, hasMore: page.offset + posts.length < total } };
};

module.exports = { build, scorePosts };

const { literal } = require('sequelize');
const { FeedPost, SubscriptionTier } = require('../../db/models');
const access = require('../access/access.service');
const engagement = require('../engagement/engagement.service');
const users = require('../users/users.serializer');
const storage = require('../../services/storage');
const sanitize = require('../../utils/sanitize');

const LIST_ATTRIBUTES = [
  'id', 'authorId', 'createdAt', 'updatedAt', 'moderationStatus', 'isPinned', 'requiredTierId',
  [literal('(SELECT c.tier_id FROM contents c WHERE c.content_id = `FeedPost`.`content_id`)'), 'contentTierId'],
  [literal('LEFT(`post_content`, 120)'), 'teaserExcerpt'],
];

const price = (tier) => Number(tier.price || 0);

const gateTierFor = (post, tiersById) => {
  const ids = [post.requiredTierId, post.get('contentTierId')].filter((id) => id != null);
  const candidates = ids.map((id) => tiersById.get(String(id))).filter(Boolean);
  return candidates.sort((a, b) => price(b) - price(a))[0] || null;
};

const lockedShape = (post, tier, author) => ({
  id: post.id,
  authorId: post.authorId,
  author,
  createdAt: post.createdAt,
  updatedAt: post.updatedAt,
  moderationStatus: post.moderationStatus,
  isPinned: post.isPinned,
  locked: true,
  teaser: {
    title: 'Subscriber-only post',
    excerpt: sanitize.plain(post.get('teaserExcerpt') || '', 120),
  },
  access: access.accessMetadata(tier),
});

const serializePosts = async (rows, { userId = null, actor = null } = {}) => {
  const authors = await users.authorMap(rows.map((row) => ({ authorId: row.authorId })));
  const tierIds = rows.flatMap((row) => [row.requiredTierId, row.get('contentTierId')]).filter((id) => id != null);
  const tiers = tierIds.length ? await SubscriptionTier.findAll({ where: { id: [...new Set(tierIds)] } }) : [];
  const tiersById = new Map(tiers.map((tier) => [String(tier.id), tier]));
  const gates = new Map(rows.map((row) => [String(row.id), gateTierFor(row, tiersById)]));
  const gateTiers = [...new Map([...gates.values()].filter(Boolean).map((tier) => [String(tier.id), tier])).values()];
  const resolved = await access.resolveTierAccess(userId, gateTiers, actor, null);
  const unlockedIds = rows
    .filter((row) => {
      const tier = gates.get(String(row.id));
      if (!tier) return true;
      return access.isAdmin(actor) || access.sameId(userId, row.authorId) || !!resolved.access.get(String(tier.id));
    })
    .map((row) => row.id);

  const unlockedSet = new Set(unlockedIds.map(String));
  const fullRows = unlockedIds.length ? await FeedPost.findAll({ where: { id: unlockedIds } }) : [];
  const fullById = new Map(fullRows.map((row) => [String(row.id), row]));
  const mediaUrls = new Map(await Promise.all(fullRows.map(async (row) => [
    String(row.id), await storage.urlFor(row.get('mediaUrl')),
  ])));
  const counts = await engagement.countsFor('feed_post', unlockedIds, userId);
  const liked = await engagement.likedByMe('feed_post', unlockedIds, userId);
  const following = await engagement.followingAuthors(rows.map((row) => row.authorId), userId);

  return rows.map((row) => {
    const author = authors.get(String(row.authorId)) || null;
    const tier = gates.get(String(row.id));
    if (tier && !unlockedSet.has(String(row.id))) return lockedShape(row, tier, author);
    const full = fullById.get(String(row.id)) || row;
    const entryCounts = counts.get(String(row.id)) || { likeCount: 0, commentCount: 0, shareCount: 0 };
    return {
      ...full.toJSON(),
      mediaUrl: mediaUrls.get(String(row.id)) ?? null,
      author,
      locked: false,
      ...entryCounts,
      ...(userId && {
        likedByMe: liked.has(String(row.id)),
        followingAuthor: following.has(String(row.authorId)),
      }),
    };
  });
};

const serializePost = async (row, ctx) => (await serializePosts([row], ctx))[0];

module.exports = { LIST_ATTRIBUTES, serializePost, serializePosts, gateTierFor };

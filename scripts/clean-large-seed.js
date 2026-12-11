// Deletes ONLY the large demo dataset created by
// backend/src/db/seeders/005-large-demo-dataset.js (users genzo_* and every
// row that references them, in FK-safe order). Persona accounts (aria_creator,
// kenji_author, jordan_reader, mod_taylor, demo_admin) and their content from
// seeders 002-004 are preserved, except generated engagement rows authored by
// genzo_* users on persona content.
//
// Run with the backend's database env configured, frozen-example:
//   node scripts/clean-large-seed.js
// from the repo root, or inside the backend container:
//   docker exec <backend> node /app/scripts/clean-large-seed.js
const path = require('path');
// Resolve sequelize from the backend's node_modules (this script lives at the
// repo root, outside the backend package).
const { Op } = require(require.resolve('sequelize', {
  paths: [path.join(__dirname, '..', 'backend')],
}));
const models = require('../backend/src/db/models');

const inIds = (ids) => ({ [Op.in]: ids });

(async () => {
  const { sequelize } = models;
  const genzo = await models.User.findAll({
    where: { username: { [Op.like]: 'genzo\\_%' } },
    attributes: ['id', 'username'],
    raw: true,
  });
  if (!genzo.length) {
    console.log('clean-large-seed: no genzo_* users found, nothing to do');
    await sequelize.close();
    return;
  }
  const userIds = genzo.map((u) => Number(u.id));
  console.log(`clean-large-seed: deleting data for ${userIds.length} genzo_* users`);

  const destroy = async (label, promise) => {
    const n = await promise.catch((e) => { console.log(`  ! ${label}: ${e.message}`); return 0; });
    if (n) console.log(`  ${label}: ${n}`);
    return n;
  };

  const contents = await models.Content.findAll({ where: { creatorId: inIds(userIds) }, attributes: ['id'], raw: true });
  const contentIds = contents.map((c) => Number(c.id));
  const chapters = contentIds.length
    ? await models.Chapter.findAll({ where: { contentId: inIds(contentIds) }, attributes: ['id'], raw: true })
    : [];
  const chapterIds = chapters.map((c) => Number(c.id));
  const threads = await models.ForumThread.findAll({ where: { creatorId: inIds(userIds) }, attributes: ['id'], raw: true });
  const threadIds = threads.map((t) => Number(t.id));
  const posts = await models.FeedPost.findAll({ where: { authorId: inIds(userIds) }, attributes: ['id'], raw: true });
  const postIds = posts.map((p) => Number(p.id));
  // Seeded categories whose owner happens to be a persona (mod_taylor /
  // demo_admin / aria_creator) — delete by the 005 spec names (keep in sync
  // with CATEGORY_SPECS in backend/src/db/seeders/005-large-demo-dataset.js).
  const SEEDED_CATEGORY_NAMES = [
    'Weekend Reads Club', 'Process & WIP Corner', 'Harbor & Guild Lore',
    'Print & Merch Swap', 'Newcomer Introductions', 'Fanworks & Studies',
    'Polls & Predictions', 'Reader Feedback', 'Creator Business',
    'Language Corner', 'Event Meetups', 'Off-Topic Lounge',
  ];
  const categories = await models.ForumCategory.findAll({
    where: { [Op.or]: [{ ownerId: inIds(userIds) }, { categoryName: inIds(SEEDED_CATEGORY_NAMES) }] },
    attributes: ['id'], raw: true,
  });
  const categoryIds = categories.map((c) => Number(c.id));
  const ads = await models.AdPost.findAll({ where: { adminId: inIds(userIds) }, attributes: ['id'], raw: true });
  const adIds = ads.map((a) => Number(a.id));
  // Persona users may hold purchases/subscriptions against genzo items/tiers;
  // those rows must go too or the FKs block item/tier deletion.
  const tiers = await models.SubscriptionTier.findAll({ where: { creatorId: inIds(userIds) }, attributes: ['id'], raw: true });
  const tierIds = tiers.map((t) => Number(t.id));
  const items = await models.MarketplaceItem.findAll({ where: { creatorId: inIds(userIds) }, attributes: ['id'], raw: true });
  const itemIds = items.map((i) => Number(i.id));

  // Leaf / polymorphic engagement first.
  await destroy('notifications', models.Notification.destroy({ where: { userId: inIds(userIds) } }));
  await destroy('personal messages', models.PersonalMessage.destroy({
    where: { [Op.or]: [{ senderId: inIds(userIds) }, { receiverId: inIds(userIds) }] },
  }));
  await destroy('message requests', models.MessageRequest.destroy({
    where: { [Op.or]: [{ requesterId: inIds(userIds) }, { recipientId: inIds(userIds) }] },
  }));
  await destroy('user blocks', models.UserBlock.destroy({
    where: { [Op.or]: [{ blockerId: inIds(userIds) }, { blockedUserId: inIds(userIds) }] },
  }).catch(() => 0));
  await destroy('reports', models.Report.destroy({
    where: { [Op.or]: [{ reporterId: inIds(userIds) }, { reportedUserId: inIds(userIds) }] },
  }));
  await destroy('tips', models.Tip.destroy({
    where: { [Op.or]: [{ fromUserId: inIds(userIds) }, { toCreatorId: inIds(userIds) }] },
  }));
  await destroy('purchases', models.Purchase.destroy({
    where: { [Op.or]: [{ userId: inIds(userIds) }, ...(itemIds.length ? [{ itemId: inIds(itemIds) }] : [])] },
  }));
  await destroy('subscriptions', models.UserSubscription.destroy({
    where: { [Op.or]: [{ userId: inIds(userIds) }, ...(tierIds.length ? [{ tierId: inIds(tierIds) }] : [])] },
  }));
  await destroy('likes', models.Like.destroy({ where: { userId: inIds(userIds) } }));
  await destroy('shares', models.Share.destroy({ where: { userId: inIds(userIds) } }));
  await destroy('comments', models.Comment.destroy({ where: { userId: inIds(userIds) } }));

  // Forum replies/threads/categories owned by genzo users.
  await destroy('forum replies', models.ForumReply.destroy({
    where: { [Op.or]: [{ userId: inIds(userIds) }, ...(threadIds.length ? [{ threadId: inIds(threadIds) }] : [])] },
  }));
  if (threadIds.length) {
    await destroy('forum threads (genzo-owned)', models.ForumThread.destroy({ where: { id: inIds(threadIds) } }));
  }
  await destroy('remaining genzo forum threads', models.ForumThread.destroy({ where: { creatorId: inIds(userIds) } }));

  // Posts and their dependent rows.
  if (postIds.length) {
    await destroy('shares on genzo posts', models.Share.destroy({ where: { postId: inIds(postIds) } }));
    await destroy('comments on genzo posts', models.Comment.destroy({ where: { targetType: 'feed_post', targetId: inIds(postIds) } }));
    await destroy('likes on genzo posts', models.Like.destroy({ where: { targetType: 'feed_post', targetId: inIds(postIds) } }));
  }
  await destroy('feed posts', models.FeedPost.destroy({ where: { authorId: inIds(userIds) } }));

  // Ads and their aggregates.
  if (adIds.length) {
    await destroy('ad daily aggregates', models.AdEventDaily.destroy({ where: { id: inIds(adIds) } }));
    await destroy('ad events', models.AdEvent.destroy({ where: { adId: inIds(adIds) } }));
    await destroy('ad posts', models.AdPost.destroy({ where: { id: inIds(adIds) } }));
  }

  // Catalogue: pages -> chapters -> taggings -> contents, artworks, items, tiers.
  if (chapterIds.length) {
    await destroy('chapter pages', models.ChapterPage.destroy({ where: { chapterId: inIds(chapterIds) } }));
    await destroy('comments on genzo chapters', models.Comment.destroy({ where: { targetType: 'chapter', targetId: inIds(chapterIds) } }));
    await destroy('chapters', models.Chapter.destroy({ where: { id: inIds(chapterIds) } }));
  }
  if (contentIds.length) {
    await destroy('content taggings', models.Tagging.destroy({ where: { taggableType: 'content', taggableId: inIds(contentIds) } }));
    await destroy('contents', models.Content.destroy({ where: { id: inIds(contentIds) } }));
  }
  await destroy('artworks', models.Artwork.destroy({ where: { creatorId: inIds(userIds) } }));
  await destroy('items', models.MarketplaceItem.destroy({ where: { creatorId: inIds(userIds) } }));
  await destroy('tiers', models.SubscriptionTier.destroy({ where: { creatorId: inIds(userIds) } }));

  // Forum categories last (threads above reference them). Persona-authored
  // threads/replies inside seeded categories must go first, plus the scoped
  // forum_owner/forum_moderator grants pointing at those categories.
  if (categoryIds.length) {
    const seededThreads = await models.ForumThread.findAll({
      where: { categoryId: inIds(categoryIds) }, attributes: ['id'], raw: true,
    });
    const seededThreadIds = seededThreads.map((t) => Number(t.id));
    if (seededThreadIds.length) {
      await destroy('forum replies in seeded categories', models.ForumReply.destroy({
        where: { threadId: inIds(seededThreadIds) },
      }));
      await destroy('forum threads in seeded categories', models.ForumThread.destroy({
        where: { id: inIds(seededThreadIds) },
      }));
    }
    await destroy('scoped forum role grants', models.UserRole.destroy({
      where: { scopeType: 'forum_category', scopeId: inIds(categoryIds) },
    }));
    await destroy('forum categories', models.ForumCategory.destroy({ where: { id: inIds(categoryIds) } }));
  }

  await destroy('follows', models.Follow.destroy({
    where: { [Op.or]: [{ followerId: inIds(userIds) }, { followingId: inIds(userIds) }] },
  }));
  await destroy('user roles', models.UserRole.destroy({ where: { userId: inIds(userIds) } }));
  await destroy('refresh tokens', models.RefreshToken.destroy({ where: { userId: inIds(userIds) } }).catch(() => 0));
  await destroy('device tokens', models.DeviceToken.destroy({ where: { userId: inIds(userIds) } }).catch(() => 0));
  await destroy('users', models.User.destroy({ where: { id: inIds(userIds) } }));

  console.log('clean-large-seed: done (shared tags/genres were left in place)');
  await sequelize.close();
})().catch((e) => { console.error(e); process.exit(1); });

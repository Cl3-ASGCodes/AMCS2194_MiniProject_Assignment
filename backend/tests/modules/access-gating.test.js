const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { FeedPost, SubscriptionTier, UserSubscription } = require('../../src/db/models');
const { invalidateContentCache } = require('../../src/services/cache');

describeDb('Subscription access gating', () => {
  let creator;
  let otherCreator;
  let highSubscriber;
  let lowSubscriber;
  let cancelSubscriber;
  let stranger;
  let admin;
  let highTier;
  let lowTier;
  let highPost;
  let lowPost;

  beforeAll(async () => {
    await invalidateContentCache();
    creator = await makeUser('creator');
    otherCreator = await makeUser('creator');
    highSubscriber = await makeUser('user');
    lowSubscriber = await makeUser('user');
    cancelSubscriber = await makeUser('user');
    stranger = await makeUser('user');
    admin = await makeUser('admin');

    const createTier = async (price) => {
      const r = await request(app).post('/api/v1/tiers').set('Authorization', bearer(creator))
        .send({ tierName: `Gate ${price} ${Date.now()}`, price, billingCycle: 'monthly', currency: 'USD' });
      expect(r.status).toBe(201);
      return r.body.data;
    };
    highTier = await createTier(20);
    lowTier = await createTier(5);

    const createPost = async (tierId, content) => {
      const r = await request(app).post('/api/v1/posts').set('Authorization', bearer(creator))
        .send({ postContent: content, requiredTierId: tierId, mediaUrl: 'secret-media-key' });
      expect(r.status).toBe(201);
      return r.body.data;
    };
    highPost = await createPost(highTier.id, 'SECRET_HIGH_BODY only for subscribers');
    lowPost = await createPost(lowTier.id, 'SECRET_LOW_BODY only for subscribers');
  });

  afterAll(async () => {
    await FeedPost.destroy({ where: { authorId: [creator.id, otherCreator.id] } });
    await UserSubscription.destroy({ where: { userId: [highSubscriber.id, lowSubscriber.id, cancelSubscriber.id] } });
    await cleanupUsers([creator, otherCreator, highSubscriber, lowSubscriber, cancelSubscriber, stranger, admin]);
    await sequelize.close();
  });

  const subscribe = async (user, tierId) => {
    const r = await request(app).post('/api/v1/subscriptions').set('Authorization', bearer(user)).send({ tierId });
    expect(r.status).toBe(201);
    return r.body.data.subscription;
  };

  test('anonymous feed, list and creator posts expose only the locked shape', async () => {
    const marker = Date.now();
    const feed = await request(app).get(`/api/v1/feed?limit=20&marker=${marker}`);
    expect(feed.status).toBe(200);
    const entries = feed.body.data.filter((entry) => entry.type === 'post').map((entry) => entry.post);
    const locked = entries.find((post) => String(post.id) === String(highPost.id));
    expect(locked).toBeDefined();
    expect(locked.locked).toBe(true);
    expect(locked.teaser.title).toBeTruthy();
    expect(locked.teaser.excerpt.length).toBeLessThanOrEqual(120);
    expect(locked.access).toMatchObject({ requiredTierId: Number(highTier.id), reason: 'SUBSCRIPTION_REQUIRED' });
    expect(locked.author).toEqual(expect.objectContaining({
      id: expect.anything(), username: creator.username,
    }));
    expect(Object.keys(locked.author).sort()).toEqual(['avatarUrl', 'displayName', 'id', 'username']);
    for (const key of ['postContent', 'mediaUrl', 'contentId', 'artworkId']) expect(locked).not.toHaveProperty(key);
    expect(feed.headers['cache-control']).toMatch(/no-store/);

    for (const path of [
      `/api/v1/posts?authorId=${creator.id}&marker=${marker}`,
      `/api/v1/creators/${creator.id}/posts?marker=${marker}`,
    ]) {
      const r = await request(app).get(path);
      expect(r.status).toBe(200);
      const post = r.body.data.find((row) => String(row.id) === String(highPost.id));
      expect(post.locked).toBe(true);
      expect(post.access.reason).toBe('SUBSCRIPTION_REQUIRED');
      expect(post).not.toHaveProperty('postContent');
    }
  });

  test('locked detail returns 403 CONTENT_LOCKED with access details and no leak', async () => {
    for (const token of [null, bearer(stranger)]) {
      const req = request(app).get(`/api/v1/posts/${highPost.id}`);
      if (token) req.set('Authorization', token);
      const r = await req;
      expect(r.status).toBe(403);
      expect(r.body.error.code).toBe('CONTENT_LOCKED');
      expect(r.body.error.details.reason).toBe('SUBSCRIPTION_REQUIRED');
      expect(r.body.error.details.requiredTierName).toBe(highTier.tierName);
      expect(r.body).not.toHaveProperty('data');
      expect(JSON.stringify(r.body)).not.toContain('SECRET_HIGH_BODY');
      expect(JSON.stringify(r.body)).not.toContain('secret-media-key');
    }
  });

  test('owner, admin and higher-or-equal same-creator subscriptions unlock', async () => {
    const owner = await request(app).get(`/api/v1/posts/${highPost.id}`).set('Authorization', bearer(creator));
    expect(owner.status).toBe(200);
    expect(owner.body.data.locked).toBe(false);
    expect(owner.body.data.postContent).toContain('SECRET_HIGH_BODY');
    expect(owner.body.data.author.id).toBe(creator.id);

    const adminRead = await request(app).get(`/api/v1/posts/${highPost.id}`).set('Authorization', bearer(admin));
    expect(adminRead.status).toBe(200);
    expect(adminRead.body.data.locked).toBe(false);

    await subscribe(highSubscriber, highTier.id);
    const unlocked = await request(app).get(`/api/v1/posts/${highPost.id}`).set('Authorization', bearer(highSubscriber));
    expect(unlocked.status).toBe(200);
    expect(unlocked.body.data.locked).toBe(false);
    expect(unlocked.body.data.postContent).toContain('SECRET_HIGH_BODY');

    await subscribe(lowSubscriber, lowTier.id);
    const stillLocked = await request(app).get(`/api/v1/posts/${highPost.id}`).set('Authorization', bearer(lowSubscriber));
    expect(stillLocked.status).toBe(403);
    expect(stillLocked.body.error.code).toBe('CONTENT_LOCKED');
    const lowUnlocked = await request(app).get(`/api/v1/posts/${lowPost.id}`).set('Authorization', bearer(lowSubscriber));
    expect(lowUnlocked.status).toBe(200);
  });

  test('cancelled but unexpired subscription keeps access', async () => {
    const subscription = await subscribe(cancelSubscriber, highTier.id);
    const cancelled = await request(app).patch(`/api/v1/subscriptions/${subscription.id}/cancel`)
      .set('Authorization', bearer(cancelSubscriber));
    expect(cancelled.status).toBe(200);
    expect(new Date(cancelled.body.data.endDate).getTime()).toBeGreaterThan(Date.now());
    const r = await request(app).get(`/api/v1/posts/${highPost.id}`).set('Authorization', bearer(cancelSubscriber));
    expect(r.status).toBe(200);
    expect(r.body.data.locked).toBe(false);
  });

  test('creator access endpoint supports anonymous and authenticated callers', async () => {
    const anonymous = await request(app).get(`/api/v1/creators/${creator.id}/access`);
    expect(anonymous.status).toBe(200);
    expect(anonymous.body.data).toMatchObject({
      creatorId: Number(creator.id), hasAccess: false, followerCount: 0, following: false, maxTierPrice: 0,
    });
    expect(anonymous.body.data.tiers).toHaveLength(2);
    expect(anonymous.body.data.tiers.every((tier) => tier.hasAccess === false)).toBe(true);

    const followed = await request(app).put(`/api/v1/follows/${creator.id}`).set('Authorization', bearer(stranger));
    expect(followed.status).toBe(200);
    const authed = await request(app).get(`/api/v1/creators/${creator.id}/access`).set('Authorization', bearer(stranger));
    expect(authed.body.data.following).toBe(true);
    expect(authed.body.data.followerCount).toBeGreaterThanOrEqual(1);
    expect(await SubscriptionTier.count({ where: { creatorId: creator.id } })).toBe(2);
  });

  test('creator posts are scoped to the requested creator', async () => {
    const r = await request(app).get(`/api/v1/creators/${otherCreator.id}/posts`);
    expect(r.status).toBe(200);
    expect(r.body.data.some((post) => String(post.id) === String(highPost.id))).toBe(false);
    expect(SubscriptionTier.count({ where: { creatorId: otherCreator.id } })).resolves.toBe(0);
  });
});

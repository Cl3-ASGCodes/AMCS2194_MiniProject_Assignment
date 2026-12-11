const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { FeedPost, MarketplaceItem, SubscriptionTier, UserSubscription, Tip, Purchase } = require('../../src/db/models');

describeDb('Creator dashboard', () => {
  let creator;
  let otherCreator;
  let supporter;
  let otherSupporter;
  let plain;
  let admin;
  let tier;
  let otherTier;
  let item;
  let otherItem;
  let post;

  beforeAll(async () => {
    creator = await makeUser('creator');
    otherCreator = await makeUser('creator');
    supporter = await makeUser('user');
    otherSupporter = await makeUser('user');
    plain = await makeUser('user');
    admin = await makeUser('admin');

    const mkTier = async (user, name) => {
      const r = await request(app).post('/api/v1/tiers').set('Authorization', bearer(user))
        .send({ tierName: `${name} ${Date.now()}`, price: 12, billingCycle: 'monthly', currency: 'USD' });
      expect(r.status).toBe(201);
      return r.body.data;
    };
    tier = await mkTier(creator, 'Dashboard tier');
    otherTier = await mkTier(otherCreator, 'Other tier');

    const mkItem = async (user, name) => {
      const r = await request(app).post('/api/v1/items').set('Authorization', bearer(user))
        .send({ itemName: `${name} ${Date.now()}`, price: 5, itemType: 'other' });
      expect(r.status).toBe(201);
      return r.body.data;
    };
    item = await mkItem(creator, 'Dashboard item');
    otherItem = await mkItem(otherCreator, 'Other item');

    const postResponse = await request(app).post('/api/v1/posts').set('Authorization', bearer(creator))
      .send({ postContent: 'Dashboard activity post content' });
    expect(postResponse.status).toBe(201);
    post = postResponse.body.data;

    expect((await request(app).post('/api/v1/subscriptions').set('Authorization', bearer(supporter)).send({ tierId: tier.id })).status).toBe(201);
    expect((await request(app).post('/api/v1/subscriptions').set('Authorization', bearer(otherSupporter)).send({ tierId: otherTier.id })).status).toBe(201);
    expect((await request(app).post('/api/v1/tips').set('Authorization', bearer(supporter))
      .send({ creatorId: creator.id, amount: 7, currency: 'USD', message: 'Great work' })).status).toBe(201);
    expect((await request(app).post('/api/v1/tips').set('Authorization', bearer(otherSupporter))
      .send({ creatorId: otherCreator.id, amount: 99, currency: 'USD' })).status).toBe(201);
    expect((await request(app).post('/api/v1/purchases').set('Authorization', bearer(supporter))
      .send({ itemId: item.id, currency: 'USD' })).status).toBe(201);
    expect((await request(app).post('/api/v1/purchases').set('Authorization', bearer(otherSupporter))
      .send({ itemId: otherItem.id, currency: 'USD' })).status).toBe(201);
    expect((await request(app).put(`/api/v1/follows/${creator.id}`).set('Authorization', bearer(supporter))).status).toBe(200);
  });

  afterAll(async () => {
    await Purchase.destroy({ where: { userId: [supporter.id, otherSupporter.id] } });
    await Tip.destroy({ where: { fromUserId: [supporter.id, otherSupporter.id] } });
    await UserSubscription.destroy({ where: { userId: [supporter.id, otherSupporter.id] } });
    await FeedPost.destroy({ where: { id: post.id } });
    await SubscriptionTier.destroy({ where: { id: [tier.id, otherTier.id] } });
    await MarketplaceItem.destroy({ where: { id: [item.id, otherItem.id] } });
    await cleanupUsers([creator, otherCreator, supporter, otherSupporter, plain, admin]);
    await sequelize.close();
  });

  test('requires authentication; any verified user (incl. normal users) may open the Creator Hub', async () => {
    expect((await request(app).get('/api/v1/creator/dashboard/overview')).status).toBe(401);
    const plainResponse = await request(app).get('/api/v1/creator/dashboard/overview').set('Authorization', bearer(plain));
    expect(plainResponse.status).toBe(200);
    expect(plainResponse.body.data.tierCount).toBe(0);
    const adminResponse = await request(app).get('/api/v1/creator/dashboard/overview').set('Authorization', bearer(admin));
    expect(adminResponse.status).toBe(200);
    expect(adminResponse.body.data.tierCount).toBe(0);
  });

  test('overview aggregates only the authenticated creator data', async () => {
    const r = await request(app).get('/api/v1/creator/dashboard/overview').set('Authorization', bearer(creator));
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({
      activeSupporters: 1,
      tierCount: 1,
      itemCount: 1,
      totalItemSales: 5,
      totalSubscriptionRevenue: 12,
      followerCount: 1,
      currency: 'BASE',
    });
    expect(r.body.data.totalTips).toBeGreaterThanOrEqual(7);
    expect(new Date(r.body.data.range.from).getTime()).toBeLessThanOrEqual(Date.now());
    expect(r.body.data).not.toHaveProperty('otherCreator');
  });

  test('supporters lists identity, tier and dates with pagination', async () => {
    const r = await request(app).get('/api/v1/creator/dashboard/supporters?page=1&limit=10')
      .set('Authorization', bearer(creator));
    expect(r.status).toBe(200);
    expect(r.body.meta.total).toBe(1);
    expect(r.body.data[0]).toMatchObject({
      userId: supporter.id, tierId: tier.id, price: 12, status: 'active',
    });
    expect(r.body.data[0].author.username).toBe(supporter.username);
    expect(r.body.data[0].tierName).toBe(tier.tierName);
    expect(r.body.data[0].startDate).toBeTruthy();
    expect(r.body.data[0].endDate).toBeTruthy();
    expect(JSON.stringify(r.body)).not.toContain(otherSupporter.username);
  });

  test('income exposes totals, by-currency breakdown and time series', async () => {
    const r = await request(app).get('/api/v1/creator/dashboard/income?range=30d').set('Authorization', bearer(creator));
    expect(r.status).toBe(200);
    expect(r.body.data.totals.grossBaseCurrency).toBeGreaterThanOrEqual(24);
    expect(r.body.data.totals.netBaseCurrency).toBeGreaterThan(0);
    expect(r.body.data.totals.platformFeeBaseCurrency).toBeGreaterThanOrEqual(0);
    expect(r.body.data.totals.byCurrency.length).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(r.body.data.timeSeries)).toBe(true);
    expect(r.body.data.sources).toMatchObject({ subscriptions: 1, purchases: 1, tips: 1 });
    // The other creator's 99 tip must not leak into this creator's income.
    expect(r.body.data.timeSeries.some((bucket) => Number(bucket.grossBaseCurrency) === 99)).toBe(false);
  });

  test('activity lists creator-scoped typed events', async () => {
    const r = await request(app).get('/api/v1/creator/dashboard/activity?page=1&limit=20')
      .set('Authorization', bearer(creator));
    expect(r.status).toBe(200);
    const types = r.body.data.map((entry) => entry.type);
    for (const type of ['tip', 'purchase', 'subscription', 'follow', 'post']) expect(types).toContain(type);
    expect(r.body.data.find((entry) => entry.type === 'tip').amount).toBeGreaterThan(0);
    expect(r.body.data.find((entry) => entry.type === 'post').id).toBe(post.id);
    expect(JSON.stringify(r.body)).not.toContain(otherSupporter.username);
    // The other creator's 99 tip must not appear, while timestamps/ids may legitimately contain "99".
    expect(r.body.data.some((entry) => Number(entry.amount) === 99)).toBe(false);
  });
});

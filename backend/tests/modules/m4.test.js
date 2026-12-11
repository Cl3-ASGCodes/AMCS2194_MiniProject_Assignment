const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { SubscriptionTier, UserSubscription, Purchase, MarketplaceItem } = require('../../src/db/models');

describeDb('M4 tiers, subscriptions, purchases and tips', () => {
  let creator;
  let user;
  let stranger;

  beforeAll(async () => {
    creator = await makeUser('creator');
    user = await makeUser('user');
    stranger = await makeUser('user');
  });

  afterAll(async () => {
    await cleanupUsers([creator, user, stranger]);
    await sequelize.close();
  });

  const createTier = async (token, overrides = {}) => {
    const r = await request(app).post('/api/v1/tiers').set('Authorization', token)
      .send({ tierName: `Tier ${Date.now()}`, price: 10, billingCycle: 'monthly', currency: 'MYR', ...overrides });
    expect(r.status).toBe(201);
    return r.body.data;
  };

  const createItem = async (token, overrides = {}) => {
    const r = await request(app).post('/api/v1/items').set('Authorization', token)
      .send({ itemName: `Item ${Date.now()}`, price: 5, itemType: 'other', ...overrides });
    expect(r.status).toBe(201);
    return r.body.data;
  };

  test('tier create requires auth; any verified user may create a tier (self-service Creator Hub)', async () => {
    expect((await request(app).post('/api/v1/tiers').send({ tierName: 'x', price: 1 })).status).toBe(401);
    const r = await request(app).post('/api/v1/tiers').set('Authorization', bearer(user))
      .send({ tierName: `Normal user tier ${Date.now()}`, price: 1, billingCycle: 'monthly', currency: 'MYR' });
    expect(r.status).toBe(201);
    expect((await request(app).delete(`/api/v1/tiers/${r.body.data.id}`).set('Authorization', bearer(user))).status).toBe(200);
  });

  test('tier create validates price and billing cycle', async () => {
    const r = await request(app).post('/api/v1/tiers').set('Authorization', bearer(creator))
      .send({ tierName: 'x', price: -1, billingCycle: 'weekly' });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('VALIDATION');
  });

  test('tier happy path: create, list, update, access true/false, delete', async () => {
    const tier = await createTier(bearer(creator));
    const list = await request(app).get(`/api/v1/tiers?creator_id=${creator.id}`);
    expect(list.status).toBe(200);
    const listedTier = list.body.data.find((t) => String(t.id) === String(tier.id));
    expect(listedTier).toBeTruthy();
    expect(String(listedTier.creator.id)).toBe(String(creator.id));
    expect(listedTier.creator.username).toBe(creator.username);

    expect((await request(app).get(`/api/v1/tiers/${tier.id}/access`).set('Authorization', bearer(stranger))).body.data.hasAccess).toBe(false);
    expect((await request(app).get(`/api/v1/tiers/${tier.id}/access`).set('Authorization', bearer(creator))).body.data.hasAccess).toBe(true);

    const updated = await request(app).put(`/api/v1/tiers/${tier.id}`).set('Authorization', bearer(creator)).send({ price: 12 });
    expect(updated.status).toBe(200);
    expect(Number(updated.body.data.price)).toBe(12);

    const foreign = await request(app).put(`/api/v1/tiers/${tier.id}`).set('Authorization', bearer(user)).send({ price: 99 });
    expect(foreign.status).toBe(403);

    const removed = await request(app).delete(`/api/v1/tiers/${tier.id}`).set('Authorization', bearer(creator));
    expect(removed.status).toBe(200);
    expect(await SubscriptionTier.findByPk(tier.id)).toBeNull();
  });

  test('subscription happy path, duplicate 409, cancel and access until end_date', async () => {
    const tier = await createTier(bearer(creator));
    const first = await request(app).post('/api/v1/subscriptions').set('Authorization', bearer(user))
      .send({ tierId: tier.id });
    expect(first.status).toBe(201);
    expect(first.body.data.subscription.status).toBe('active');
    expect(new Date(first.body.data.subscription.endDate)).toBeInstanceOf(Date);

    const duplicate = await request(app).post('/api/v1/subscriptions').set('Authorization', bearer(user))
      .send({ tierId: tier.id });
    expect(duplicate.status).toBe(409);

    const access = await request(app).get(`/api/v1/tiers/${tier.id}/access`).set('Authorization', bearer(user));
    expect(access.body.data.hasAccess).toBe(true);

    const cancelled = await request(app).patch(`/api/v1/subscriptions/${first.body.data.subscription.id}/cancel`)
      .set('Authorization', bearer(user));
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.status).toBe('cancelled');
    expect((await request(app).get(`/api/v1/tiers/${tier.id}/access`).set('Authorization', bearer(user))).body.data.hasAccess).toBe(true);

    const notOwner = await request(app).patch(`/api/v1/subscriptions/${first.body.data.subscription.id}/cancel`)
      .set('Authorization', bearer(stranger));
    expect(notOwner.status).toBe(403);

    const blockedDelete = await request(app).delete(`/api/v1/tiers/${tier.id}`).set('Authorization', bearer(creator));
    expect(blockedDelete.status).toBe(409);
  });

  test('failed payment creates no active subscription', async () => {
    const tier = await createTier(bearer(creator), { price: 1.13 });
    const failed = await request(app).post('/api/v1/subscriptions').set('Authorization', bearer(stranger))
      .send({ tierId: tier.id });
    expect(failed.status).toBe(422);
    expect(failed.body.error.code).toBe('PAYMENT_FAILED');
    const active = await UserSubscription.count({ where: { tierId: tier.id, userId: stranger.id, status: 'active' } });
    expect(active).toBe(0);
  });

  test('purchase happy path and failed purchase row', async () => {
    const item = await createItem(bearer(creator));
    const paid = await request(app).post('/api/v1/purchases').set('Authorization', bearer(user))
      .send({ itemId: item.id, currency: 'MYR', country: 'MY' });
    expect(paid.status).toBe(201);
    expect(paid.body.data.purchase.paymentStatus).toBe('paid');
    expect(paid.body.data.charge.route).toBe('local-my');
    expect(paid.body.data.purchase.externalGatewayRef).toMatch(/^mock_/);

    const failedItem = await createItem(bearer(creator), { price: 1.13 });
    const failed = await request(app).post('/api/v1/purchases').set('Authorization', bearer(user))
      .send({ itemId: failedItem.id });
    expect(failed.status).toBe(201);
    expect(failed.body.data.purchase.paymentStatus).toBe('failed');
    expect(await Purchase.count({ where: { userId: user.id, itemId: failedItem.id, paymentStatus: 'failed' } })).toBe(1);

    const mine = await request(app).get('/api/v1/purchases/me').set('Authorization', bearer(user));
    expect(mine.status).toBe(200);
    expect(mine.body.meta.total).toBeGreaterThanOrEqual(2);
  });

  test('tips use the tips table and reject self-tips', async () => {
    const tipped = await request(app).post('/api/v1/tips').set('Authorization', bearer(user))
      .send({ creatorId: creator.id, amount: 3, currency: 'MYR' });
    expect(tipped.status).toBe(201);
    expect(String(tipped.body.data.tip.toCreatorId)).toBe(String(creator.id));

    const self = await request(app).post('/api/v1/tips').set('Authorization', bearer(creator))
      .send({ creatorId: creator.id, amount: 3, currency: 'MYR' });
    expect(self.status).toBe(422);
    expect(self.body.error.code).toBe('SELF_TIP');

    const plainUserSelf = await request(app).post('/api/v1/tips').set('Authorization', bearer(user))
      .send({ creatorId: user.id, amount: 3, currency: 'MYR' });
    expect(plainUserSelf.status).toBe(422);
    expect(plainUserSelf.body.error.code).toBe('SELF_TIP');
  });

  test('item validation and owner checks', async () => {
    const invalid = await request(app).post('/api/v1/items').set('Authorization', bearer(creator))
      .send({ itemName: 'x', price: 1, itemType: 'unknown-type' });
    expect(invalid.status).toBe(400);

    const item = await createItem(bearer(creator));
    const foreign = await request(app).put(`/api/v1/items/${item.id}`).set('Authorization', bearer(user)).send({ price: 99 });
    expect(foreign.status).toBe(403);

    const removed = await request(app).delete(`/api/v1/items/${item.id}`).set('Authorization', bearer(creator));
    expect(removed.status).toBe(200);
    expect(await MarketplaceItem.findByPk(item.id)).toBeNull();
  });

  test('item edit with a long signed media URL keeps the stored key; long external URL is stored', async () => {
    const key = `items/${creator.id}/e2e-${Date.now()}.png`;
    const item = await createItem(bearer(creator), { mediaUrl: key });
    try {
      const signed = `https://bucket.example.com/${key}?sig=${'y'.repeat(600)}`;
      const patched = await request(app).put(`/api/v1/items/${item.id}`).set('Authorization', bearer(creator))
        .send({ mediaUrl: signed });
      expect(patched.status).toBe(200);
      expect((await MarketplaceItem.findByPk(item.id)).mediaUrl).toBe(key);

      const longUrl = `https://cdn.example.com/banner.png?campaign=${'z'.repeat(600)}`;
      const patched2 = await request(app).put(`/api/v1/items/${item.id}`).set('Authorization', bearer(creator))
        .send({ mediaUrl: longUrl });
      expect(patched2.status).toBe(200);
      expect((await MarketplaceItem.findByPk(item.id)).mediaUrl).toBe(longUrl);
    } finally {
      await MarketplaceItem.destroy({ where: { id: item.id } });
    }
  });

  test('items expose creator summaries in list and public detail responses', async () => {
    const item = await createItem(bearer(creator), { itemName: 'Detailed item' });
    const list = await request(app).get(`/api/v1/items?creator_id=${creator.id}`);
    expect(list.status).toBe(200);
    const listedItem = list.body.data.find((row) => String(row.id) === String(item.id));
    expect(listedItem).toBeTruthy();
    expect(String(listedItem.creator.id)).toBe(String(creator.id));
    expect(listedItem.creator.username).toBe(creator.username);

    const detail = await request(app).get(`/api/v1/items/${item.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.itemName).toBe('Detailed item');
    expect(String(detail.body.data.creator.id)).toBe(String(creator.id));
    expect(detail.body.data.creator.username).toBe(creator.username);

    const missing = await request(app).get('/api/v1/items/99999999');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
  });

  test('tier q searches tierName', async () => {
    const marker = `qtier_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const tier = await createTier(bearer(creator), { tierName: `Tier ${marker}` });
    const list = await request(app).get('/api/v1/tiers').query({ q: marker });
    expect(list.status).toBe(200);
    const found = list.body.data.find((row) => String(row.id) === String(tier.id));
    expect(found).toBeTruthy();
    expect(found.tierName).toContain(marker);
  });

  test('item q searches itemName', async () => {
    const marker = `qitem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const item = await createItem(bearer(creator), { itemName: `Item ${marker}` });
    const list = await request(app).get('/api/v1/items').query({ q: marker });
    expect(list.status).toBe(200);
    const found = list.body.data.find((row) => String(row.id) === String(item.id));
    expect(found).toBeTruthy();
    expect(found.itemName).toContain(marker);
  });

  test('q combines with existing filters', async () => {
    const itemMarker = `qitemcombo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const item = await createItem(bearer(creator), { itemName: `Item ${itemMarker}`, itemType: 'other' });
    const filtered = await request(app).get('/api/v1/items')
      .query({ q: itemMarker, creator_id: creator.id, item_type: 'other' });
    expect(filtered.status).toBe(200);
    expect(filtered.body.data.some((row) => String(row.id) === String(item.id))).toBe(true);
    const wrongCreator = await request(app).get('/api/v1/items')
      .query({ q: itemMarker, creator_id: user.id, item_type: 'other' });
    expect(wrongCreator.status).toBe(200);
    expect(wrongCreator.body.data.some((row) => String(row.id) === String(item.id))).toBe(false);
    const wrongType = await request(app).get('/api/v1/items')
      .query({ q: itemMarker, creator_id: creator.id, item_type: 'skin' });
    expect(wrongType.status).toBe(200);
    expect(wrongType.body.data.some((row) => String(row.id) === String(item.id))).toBe(false);

    const tierMarker = `qtiercombo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const tier = await createTier(bearer(creator), { tierName: `Tier ${tierMarker}` });
    const tierFiltered = await request(app).get('/api/v1/tiers')
      .query({ q: tierMarker, creator_id: creator.id });
    expect(tierFiltered.status).toBe(200);
    expect(tierFiltered.body.data.some((row) => String(row.id) === String(tier.id))).toBe(true);
    const tierWrongCreator = await request(app).get('/api/v1/tiers')
      .query({ q: tierMarker, creator_id: user.id });
    expect(tierWrongCreator.status).toBe(200);
    expect(tierWrongCreator.body.data.some((row) => String(row.id) === String(tier.id))).toBe(false);

    const tierCamel = await request(app).get('/api/v1/tiers')
      .query({ q: tierMarker, creatorId: creator.id });
    expect(tierCamel.status).toBe(200);
    expect(tierCamel.body.data.some((row) => String(row.id) === String(tier.id))).toBe(true);
  });

  test('empty q fails validation', async () => {
    expect((await request(app).get('/api/v1/items').query({ q: '' })).status).toBe(400);
    expect((await request(app).get('/api/v1/tiers').query({ q: '' })).status).toBe(400);
  });
});

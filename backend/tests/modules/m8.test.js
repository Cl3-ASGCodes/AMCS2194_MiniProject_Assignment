const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { AdPost, User } = require('../../src/db/models');

describeDb('M8 admin ads and user status', () => {
  let admin;
  let user;

  beforeAll(async () => {
    admin = await makeUser('admin');
    user = await makeUser('user');
  });

  afterAll(async () => {
    await cleanupUsers([admin, user]);
    await sequelize.close();
  });

  const createAd = async (overrides = {}) => {
    const r = await request(app).post('/api/v1/admin/ads').set('Authorization', bearer(admin)).send({
      adTitle: `Ad ${Date.now()}`, status: 'active',
      startDate: new Date(Date.now() - 86400000).toISOString(),
      endDate: new Date(Date.now() + 86400000).toISOString(),
      frequency: 1,
      ...overrides,
    });
    expect(r.status).toBe(201);
    return r.body.data;
  };

  test('ads require an admin token', async () => {
    expect((await request(app).get('/api/v1/admin/ads')).status).toBe(401);
    expect((await request(app).get('/api/v1/admin/ads').set('Authorization', bearer(user))).status).toBe(403);
  });

  test('ad dates and status are validated', async () => {
    const bad = await request(app).post('/api/v1/admin/ads').set('Authorization', bearer(admin)).send({
      adTitle: 'Bad', status: 'expired',
      startDate: new Date(Date.now() + 86400000).toISOString(),
      endDate: new Date(Date.now() - 86400000).toISOString(),
    });
    expect(bad.status).toBe(400);

    const badUpdate = await request(app).post('/api/v1/admin/ads').set('Authorization', bearer(admin)).send({
      adTitle: 'Bad dates', status: 'active',
      startDate: new Date(Date.now() + 2 * 86400000).toISOString(),
      endDate: new Date(Date.now() + 86400000).toISOString(),
    });
    expect(badUpdate.status).toBe(400);
  });

  test('ad mediaUrl accepts URLs longer than 500 chars on create and update', async () => {
    const longUrl = `https://cdn.example.com/ads/banner.png?campaign=${'a'.repeat(600)}`;
    const ad = await createAd({ mediaUrl: longUrl, status: 'paused' });
    try {
      expect(ad.mediaUrl).toBe(longUrl);
      const longerUrl = `https://cdn.example.com/ads/banner2.png?campaign=${'b'.repeat(700)}`;
      const updated = await request(app).put(`/api/v1/admin/ads/${ad.id}`).set('Authorization', bearer(admin))
        .send({ mediaUrl: longerUrl });
      expect(updated.status).toBe(200);
      expect((await AdPost.findByPk(ad.id)).mediaUrl).toBe(longerUrl);
    } finally {
      await AdPost.destroy({ where: { id: ad.id } });
    }
  });

  test('public ads show only active ads inside the date window', async () => {
    const live = await createAd();
    const paused = await createAd({ status: 'paused' });
    const old = await createAd({
      status: 'active',
      startDate: new Date(Date.now() - 5 * 86400000).toISOString(),
      endDate: new Date(Date.now() - 2 * 86400000).toISOString(),
    });

    const r = await request(app).get('/api/v1/ads/active');
    expect(r.status).toBe(200);
    const ids = r.body.data.map((a) => String(a.id));
    expect(ids).toContain(String(live.id));
    expect(ids).not.toContain(String(paused.id));
    expect(ids).not.toContain(String(old.id));

    const updated = await request(app).put(`/api/v1/admin/ads/${live.id}`).set('Authorization', bearer(admin))
      .send({ status: 'paused' });
    expect(updated.status).toBe(200);
    const after = await request(app).get('/api/v1/ads/active');
    expect(after.body.data.map((a) => String(a.id))).not.toContain(String(live.id));

    const removed = await request(app).delete(`/api/v1/admin/ads/${paused.id}`).set('Authorization', bearer(admin));
    expect(removed.status).toBe(200);
    expect(await AdPost.findByPk(paused.id)).toBeNull();
  });

  test('admin cannot change own status but can suspend another user', async () => {
    const self = await request(app).patch(`/api/v1/admin/users/${admin.id}/status`)
      .set('Authorization', bearer(admin)).send({ accountStatus: 'suspended' });
    expect(self.status).toBe(400);

    const other = await request(app).patch(`/api/v1/admin/users/${user.id}/status`)
      .set('Authorization', bearer(admin)).send({ accountStatus: 'suspended' });
    expect(other.status).toBe(200);
    expect((await User.findByPk(user.id)).accountStatus).toBe('suspended');

    const blocked = await request(app).post('/api/v1/posts').set('Authorization', bearer(user))
      .send({ postContent: 'blocked' });
    expect(blocked.status).toBe(403);

    const restored = await request(app).patch(`/api/v1/admin/users/${user.id}/status`)
      .set('Authorization', bearer(admin)).send({ accountStatus: 'active' });
    expect(restored.status).toBe(200);
  });

  test('admin ads list supports search and status filters', async () => {
    const stamp = Date.now();
    const alpha = await createAd({ adTitle: `Alpha Promo ${stamp}`, status: 'draft', targetAudience: 'gamers' });
    const beta = await createAd({ adTitle: `Beta Promo ${stamp}`, status: 'paused', targetAudience: 'students' });

    const filtered = await request(app).get('/api/v1/admin/ads')
      .query({ q: `Alpha Promo ${stamp}`, status: 'draft', targetAudience: 'gamers' })
      .set('Authorization', bearer(admin));
    expect(filtered.status).toBe(200);
    expect(String(filtered.body.data[0].id)).toBe(String(alpha.id));
    expect(filtered.body.data.every((ad) => ad.status === 'draft')).toBe(true);

    const searched = await request(app).get('/api/v1/admin/ads')
      .query({ q: `Beta Promo ${stamp}` }).set('Authorization', bearer(admin));
    expect(searched.status).toBe(200);
    expect(searched.body.data.some((ad) => String(ad.id) === String(beta.id))).toBe(true);
  });

  test('admin user list exposes account status with filters', async () => {
    expect((await request(app).get('/api/v1/admin/users').set('Authorization', bearer(user))).status).toBe(403);
    const listed = await request(app).get('/api/v1/admin/users')
      .query({ q: user.username, accountStatus: 'active', role: 'user' })
      .set('Authorization', bearer(admin));
    expect(listed.status).toBe(200);
    expect(listed.body.meta.page).toBe(1);
    const found = listed.body.data.find((row) => String(row.id) === String(user.id));
    expect(found).toBeTruthy();
    expect(found.accountStatus).toBe('active');
    expect(found.passwordHash).toBeUndefined();
  });
});

const request = require('supertest');
const { Op } = require('sequelize');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { AdEvent, AdEventDaily, Report, RequestErrorLog, RequestMetricMinute } = require('../../src/db/models');
const { normalizePath } = require('../../src/services/requestMetrics');

describeDb('Admin dashboard metrics', () => {
  let admin;
  let user;
  let target;
  let ad;
  const bucket = new Date('2026-11-21T12:00:00.000Z');

  beforeAll(async () => {
    admin = await makeUser('admin');
    user = await makeUser('user');
    target = await makeUser('user');

    const created = await request(app).post('/api/v1/admin/ads').set('Authorization', bearer(admin)).send({
      adTitle: 'Dashboard test ad',
      status: 'active',
      frequency: 1,
      startDate: new Date(Date.now() - 86_400_000).toISOString(),
      endDate: new Date(Date.now() + 86_400_000).toISOString(),
    });
    ad = created.body.data;

    await Report.create({
      reporterId: user.id,
      reportedUserId: target.id,
      targetType: 'user',
      targetId: target.id,
      category: 'inappropriate',
      reason: 'Dashboard test report',
    });

    await RequestMetricMinute.create({
      id: bucket,
      statusClass: '2xx',
      requests: 100,
      errors: 4,
      durationSumMs: 12_000,
      durationMaxMs: 300,
    });
    await RequestErrorLog.create({
      requestId: 'dash-test-1',
      method: 'GET',
      path: '/api/v1/dashboard-test/:id',
      status: 500,
      errorCode: 'INTERNAL',
      message: 'Dashboard test failure',
      userId: user.id,
      durationMs: 42,
    });
  });

  afterAll(async () => {
    if (ad) {
      await AdEvent.destroy({ where: { adId: ad.id }, force: true });
      await AdEventDaily.destroy({ where: { id: ad.id }, force: true });
    }
    await RequestErrorLog.destroy({ where: { requestId: { [Op.like]: 'dash-test%' } }, force: true });
    await RequestMetricMinute.destroy({ where: { id: bucket }, force: true });
    await cleanupUsers([admin, user, target]);
    await sequelize.close();
  });

  test('ad events are deduplicated per visitor and rolled up', async () => {
    const agent = request.agent(app);
    const first = await agent.post(`/api/v1/ads/${ad.id}/events`).send({ eventType: 'impression' });
    expect(first.status).toBe(201);
    expect(first.body.data.recorded).toBe(true);

    const duplicate = await agent.post(`/api/v1/ads/${ad.id}/events`).send({ eventType: 'impression' });
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.data.recorded).toBe(false);

    const click = await agent.post(`/api/v1/ads/${ad.id}/events`).send({ eventType: 'click' });
    expect(click.status).toBe(201);

    const rollup = await AdEventDaily.findOne({ where: { id: ad.id } });
    expect(Number(rollup.impressions)).toBe(1);
    expect(Number(rollup.clicks)).toBe(1);
  });

  test('dashboard endpoints require an admin token', async () => {
    const paths = [
      '/api/v1/admin/dashboard/overview',
      '/api/v1/admin/dashboard/ads/performance',
      '/api/v1/admin/dashboard/reports',
      '/api/v1/admin/dashboard/errors',
    ];
    for (const path of paths) {
      expect((await request(app).get(path)).status).toBe(401);
      expect((await request(app).get(path).set('Authorization', bearer(user))).status).toBe(403);
    }
  });

  test('overview aggregates ads, reports, and request errors', async () => {
    const response = await request(app).get('/api/v1/admin/dashboard/overview').set('Authorization', bearer(admin));
    expect(response.status).toBe(200);
    const data = response.body.data;
    expect(data.ads.impressions).toBeGreaterThanOrEqual(1);
    expect(data.ads.clicks).toBeGreaterThanOrEqual(1);
    expect(data.reports.suspicious).toBeGreaterThanOrEqual(1);
    expect(data.requests.total).toBeGreaterThanOrEqual(100);
    expect(data.requests.errors).toBeGreaterThanOrEqual(4);
    expect(data.requests.avgResponseMs).toBeGreaterThanOrEqual(0);
  });

  test('detail endpoints return grouped dashboard rows', async () => {
    const ads = await request(app).get('/api/v1/admin/dashboard/ads/performance').set('Authorization', bearer(admin));
    expect(ads.status).toBe(200);
    expect(ads.body.data.some((row) => String(row.id) === String(ad.id))).toBe(true);

    const reports = await request(app).get('/api/v1/admin/dashboard/reports?groupBy=category')
      .set('Authorization', bearer(admin));
    expect(reports.status).toBe(200);
    expect(reports.body.data.some((row) => row.label === 'inappropriate')).toBe(true);

    const errors = await request(app).get('/api/v1/admin/dashboard/errors?statusMin=500')
      .set('Authorization', bearer(admin));
    expect(errors.status).toBe(200);
    expect(errors.body.data.some((row) => row.requestId === 'dash-test-1')).toBe(true);
  });

  test('request metrics normalize high-cardinality path segments', () => {
    expect(normalizePath('/api/v1/users/123/posts/456?x=1')).toBe('/api/v1/users/:id/posts/:id');
    expect(normalizePath('/api/v1/items/8b2f6c2c-1111-2222-3333-444455556666')).toBe('/api/v1/items/:uuid');
  });
});

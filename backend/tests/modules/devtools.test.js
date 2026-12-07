const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');

describeDb('Dev token role switching', () => {
  let admin;
  const devUsers = [];

  beforeAll(async () => {
    admin = await makeUser('admin');
  });

  afterAll(async () => {
    await cleanupUsers([admin, ...devUsers]);
    await sequelize.close();
  });

  test('dev tokens switch authoritative grants while keeping JWT role narrow', async () => {
    const creator = await request(app).post('/api/v1/dev/token').send({ role: 'creator' });
    expect(creator.status).toBe(200);
    expect(creator.body.data.user.devRole).toBe('creator');
    expect(creator.body.data.user.role).toBe('user');
    devUsers.push({ id: creator.body.data.user.id });

    const grants = await request(app).get(`/api/v1/admin/users/${creator.body.data.user.id}/roles`)
      .set('Authorization', bearer(admin));
    expect(grants.status).toBe(200);
    const names = grants.body.data.map((row) => row.roleName);
    expect(names).toContain('creator');
    expect(names).toContain('user');
    expect(names).not.toContain('admin');

    const me = await request(app).get('/api/v1/users/me').set('Authorization', `Bearer ${creator.body.data.token}`);
    expect(me.status).toBe(200);
    expect(me.body.data.grants.some((grant) => grant.role === 'creator')).toBe(true);

    expect((await request(app).get('/api/v1/admin/ads')
      .set('Authorization', `Bearer ${creator.body.data.token}`)).status).toBe(403);

    const adminToken = await request(app).post('/api/v1/dev/token').send({ role: 'admin' });
    expect(adminToken.status).toBe(200);
    expect(adminToken.body.data.user.role).toBe('admin');
    devUsers.push({ id: adminToken.body.data.user.id });
    expect((await request(app).get('/api/v1/admin/ads')
      .set('Authorization', `Bearer ${adminToken.body.data.token}`)).status).toBe(200);
  });
});

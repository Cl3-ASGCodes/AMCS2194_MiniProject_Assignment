const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { Tip, UserRole, Role } = require('../../src/db/models');

describeDb('Become creator (self-enrol)', () => {
  let plain;
  let unverified;
  let supporter;

  beforeAll(async () => {
    plain = await makeUser('user');
    unverified = await makeUser('user', { accountStatus: 'pending' });
    supporter = await makeUser('user');
  });

  afterAll(async () => {
    await Tip.destroy({ where: { fromUserId: supporter.id } });
    await cleanupUsers([plain, unverified, supporter]);
    await sequelize.close();
  });

  test('anonymous and unverified users cannot enrol', async () => {
    expect((await request(app).post('/api/v1/users/me/creator')).status).toBe(401);
    expect((await request(app).post('/api/v1/users/me/creator').set('Authorization', bearer(unverified))).status).toBe(403);
  });

  test('verified normal user gains the creator role, idempotently', async () => {
    const first = await request(app).post('/api/v1/users/me/creator').set('Authorization', bearer(plain));
    expect(first.status).toBe(200);
    expect(first.body.data.roles).toContain('creator');

    const second = await request(app).post('/api/v1/users/me/creator').set('Authorization', bearer(plain));
    expect(second.status).toBe(200);
    expect(second.body.data.roles).toContain('creator');

    const creatorRole = await Role.findOne({ where: { roleName: 'creator' } });
    const grants = await UserRole.count({ where: { userId: plain.id, roleId: creatorRole.id, revokedAt: null } });
    expect(grants).toBe(1);
  });

  test('an enrolled creator can receive tips (tip target must hold creator/admin)', async () => {
    const before = await request(app).post('/api/v1/tips').set('Authorization', bearer(supporter))
      .send({ creatorId: unverified.id, amount: 5, currency: 'MYR' });
    expect(before.status).toBe(404);

    const tip = await request(app).post('/api/v1/tips').set('Authorization', bearer(supporter))
      .send({ creatorId: plain.id, amount: 5, currency: 'MYR' });
    expect(tip.status).toBe(201);
  });
});

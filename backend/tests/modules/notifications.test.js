const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { Notification } = require('../../src/db/models');
const { notify } = require('../../src/services/notify');

describeDb('Notifications', () => {
  let user;

  beforeAll(async () => {
    user = await makeUser('user');
  });

  afterAll(async () => {
    await cleanupUsers([user]);
    await sequelize.close();
  });

  test('unread notifications can be listed and marked read', async () => {
    await notify(user.id, 'test.notice', { value: 1 });
    const row = await Notification.findOne({ where: { userId: user.id, type: 'test.notice' } });
    expect(row).not.toBeNull();

    const list = await request(app).get('/api/v1/notifications').set('Authorization', bearer(user));
    expect(list.status).toBe(200);
    expect(list.body.data.some((item) => String(item.id) === String(row.id))).toBe(true);

    const before = await request(app).get('/api/v1/notifications/unread-count').set('Authorization', bearer(user));
    expect(before.body.data.count).toBeGreaterThan(0);

    const read = await request(app).post('/api/v1/notifications/read').set('Authorization', bearer(user))
      .send({ ids: [Number(row.id)] });
    expect(read.status).toBe(200);
    expect(read.body.data.updated).toBe(1);

    const after = await request(app).get('/api/v1/notifications/unread-count').set('Authorization', bearer(user));
    expect(after.body.data.count).toBe(before.body.data.count - 1);
  });
});

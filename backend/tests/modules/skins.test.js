const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { User } = require('../../src/db/models');

describeDb('profile skins', () => {
  let admin;
  let user;
  let skinId;

  beforeAll(async () => {
    admin = await makeUser('admin');
    user = await makeUser('user');
    const created = await request(app).post('/api/v1/items').set('Authorization', bearer(admin))
      .send({ itemName: `Skin ${Date.now()}`, price: 4, itemType: 'skin' });
    expect(created.status).toBe(201);
    skinId = created.body.data.id;
  });

  afterAll(async () => {
    await cleanupUsers([admin, user]);
    await sequelize.close();
  });

  test('skins are listed and an unowned skin cannot be applied', async () => {
    const list = await request(app).get('/api/v1/skins');
    expect(list.status).toBe(200);
    expect(list.body.data.some((i) => String(i.id) === String(skinId))).toBe(true);

    const denied = await request(app).put('/api/v1/users/me/skin').set('Authorization', bearer(user))
      .send({ itemId: skinId });
    expect(denied.status).toBe(403);
  });

  test('an owned skin can be applied and reset', async () => {
    const bought = await request(app).post('/api/v1/purchases').set('Authorization', bearer(user))
      .send({ itemId: skinId, currency: 'MYR' });
    expect(bought.status).toBe(201);
    expect(bought.body.data.purchase.paymentStatus).toBe('paid');

    const applied = await request(app).put('/api/v1/users/me/skin').set('Authorization', bearer(user))
      .send({ itemId: skinId });
    expect(applied.status).toBe(200);
    expect(applied.body.data.profileSkin).toBe(String(skinId));
    expect((await User.findByPk(user.id)).profileSkin).toBe(String(skinId));

    const reset = await request(app).delete('/api/v1/users/me/skin').set('Authorization', bearer(user));
    expect(reset.status).toBe(200);
    expect((await User.findByPk(user.id)).profileSkin).toBeNull();

    const missing = await request(app).put('/api/v1/users/me/skin').set('Authorization', bearer(user))
      .send({ itemId: 999999999 });
    expect(missing.status).toBe(404);
  });
});

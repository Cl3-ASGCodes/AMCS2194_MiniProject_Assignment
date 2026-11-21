const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { Notification, UserRole, Role } = require('../../src/db/models');

describeDb('Admin roles and notifications', () => {
  let admin;
  let user;
  let young;

  beforeAll(async () => {
    admin = await makeUser('admin');
    user = await makeUser('user');
    young = await makeUser('user', { createdAt: new Date() });
  });

  afterAll(async () => {
    await cleanupUsers([admin, user, young]);
    await sequelize.close();
  });

  const createCategory = async () => {
    const r = await request(app).post('/api/v1/forum/categories').set('Authorization', bearer(user))
      .send({ categoryName: `Role cat ${Date.now()}`, description: 'test' });
    expect(r.status).toBe(201);
    return r.body.data;
  };

  test('grants and revokes scoped forum roles with notifications', async () => {
    const category = await createCategory();
    const grant = await request(app).post(`/api/v1/admin/users/${user.id}/roles`)
      .set('Authorization', bearer(admin))
      .send({ roleName: 'forum_moderator', scopeType: 'forum_category', scopeId: Number(category.id) });
    expect(grant.status).toBe(201);

    const grantedNotice = await Notification.findOne({ where: { userId: user.id, type: 'role.granted' } });
    expect(grantedNotice).not.toBeNull();

    const list = await request(app).get(`/api/v1/admin/users/${user.id}/roles`).set('Authorization', bearer(admin));
    expect(list.status).toBe(200);
    const scoped = list.body.data.find((row) => row.roleName === 'forum_moderator' && String(row.scopeId) === String(category.id));
    expect(scoped).toBeTruthy();

    const revoke = await request(app).delete(`/api/v1/admin/users/${user.id}/roles`)
      .set('Authorization', bearer(admin))
      .send({ roleName: 'forum_moderator', scopeType: 'forum_category', scopeId: Number(category.id) });
    expect(revoke.status).toBe(200);
    expect(revoke.body.data.removed).toBe(1);

    const revokedNotice = await Notification.findOne({ where: { userId: user.id, type: 'role.revoked' } });
    expect(revokedNotice).not.toBeNull();

    const role = await Role.findOne({ where: { roleName: 'forum_moderator' } });
    const active = await UserRole.findOne({ where: { userId: user.id, roleId: role.id, scopeId: category.id, revokedAt: null } });
    expect(active).toBeNull();
  });

  test('post moderator eligibility floors are enforced', async () => {
    const r = await request(app).post(`/api/v1/admin/users/${young.id}/roles`)
      .set('Authorization', bearer(admin))
      .send({ roleName: 'post_moderator' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('ELIGIBILITY_FAILED');
  });
});

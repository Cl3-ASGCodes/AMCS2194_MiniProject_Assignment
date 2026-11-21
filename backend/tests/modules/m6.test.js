const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { ForumCategory, ForumThread } = require('../../src/db/models');

describeDb('M6 forum', () => {
  let admin;
  let owner;
  let stranger;

  beforeAll(async () => {
    admin = await makeUser('admin');
    owner = await makeUser('user');
    stranger = await makeUser('user');
  });

  afterAll(async () => {
    await cleanupUsers([admin, owner, stranger]);
    await sequelize.close();
  });

  const createCategory = async () => {
    const r = await request(app).post('/api/v1/forum/categories').set('Authorization', bearer(admin))
      .send({ categoryName: `Cat ${Date.now()}`, description: 'test' });
    expect(r.status).toBe(201);
    return r.body.data;
  };

  test('verified users create categories and duplicate names are rejected', async () => {
    expect((await request(app).post('/api/v1/forum/categories').set('Authorization', bearer(owner))
      .send({ categoryName: `x-${Date.now()}` })).status).toBe(201);
    const category = await createCategory();
    const duplicate = await request(app).post('/api/v1/forum/categories').set('Authorization', bearer(admin))
      .send({ categoryName: category.categoryName });
    expect(duplicate.status).toBe(409);
    const list = await request(app).get('/api/v1/forum/categories');
    expect(list.status).toBe(200);
    expect(list.body.meta.total).toBeGreaterThan(0);
  });

  test('threads require a real category and sanitize rich text', async () => {
    const missing = await request(app).post('/api/v1/forum/threads').set('Authorization', bearer(owner))
      .send({ categoryId: 999999999, title: 'x', threadBody: 'body' });
    expect([400, 404]).toContain(missing.status);

    const category = await createCategory();
    const created = await request(app).post('/api/v1/forum/threads').set('Authorization', bearer(owner))
      .send({ categoryId: category.id, title: 'Hello', threadBody: '<p>hi</p><script>bad()</script>' });
    expect(created.status).toBe(201);
    expect(created.body.data.threadBody).not.toMatch(/script/i);

    const search = await request(app).get('/api/v1/forum/threads?q=Hello');
    expect(search.status).toBe(200);
    expect(search.body.data.some((t) => String(t.id) === String(created.body.data.id))).toBe(true);
  });

  test('delete is allowed for owner and admin but not a stranger', async () => {
    const category = await createCategory();
    const makeThread = async () => {
      const r = await request(app).post('/api/v1/forum/threads').set('Authorization', bearer(owner))
        .send({ categoryId: category.id, title: 'Thread', threadBody: 'body' });
      expect(r.status).toBe(201);
      return r.body.data.id;
    };

    const foreignId = await makeThread();
    expect((await request(app).delete(`/api/v1/forum/threads/${foreignId}`).set('Authorization', bearer(stranger))).status).toBe(403);

    const ownId = await makeThread();
    expect((await request(app).delete(`/api/v1/forum/threads/${ownId}`).set('Authorization', bearer(owner))).status).toBe(200);

    const adminId = await makeThread();
    expect((await request(app).delete(`/api/v1/forum/threads/${adminId}`).set('Authorization', bearer(admin))).status).toBe(200);
    expect(await ForumThread.findByPk(adminId)).toBeNull();
    expect(await ForumCategory.findByPk(category.id)).not.toBeNull();
  });
});

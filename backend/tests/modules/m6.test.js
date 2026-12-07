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

  test('threads support new, hot and top sorting', async () => {
    const category = await createCategory();
    const makeThread = async (title) => {
      const r = await request(app).post('/api/v1/forum/threads').set('Authorization', bearer(owner))
        .send({ categoryId: category.id, title, threadBody: 'body' });
      expect(r.status).toBe(201);
      return r.body.data;
    };
    const popular = await makeThread('Popular thread');
    const fresh = await makeThread('Fresh thread');
    const liked = await request(app).put('/api/v1/likes').set('Authorization', bearer(stranger))
      .send({ targetType: 'forum_thread', targetId: popular.id });
    expect(liked.status).toBe(200);

    for (const sort of ['new', 'hot', 'top']) {
      const list = await request(app).get(`/api/v1/forum/threads?category_id=${category.id}&sort=${sort}`);
      expect(list.status).toBe(200);
      expect(list.body.data.length).toBe(2);
    }
    const newest = await request(app).get(`/api/v1/forum/threads?category_id=${category.id}&sort=new`);
    expect(String(newest.body.data[0].id)).toBe(String(fresh.id));
    const top = await request(app).get(`/api/v1/forum/threads?category_id=${category.id}&sort=top`);
    expect(String(top.body.data[0].id)).toBe(String(popular.id));
    const hot = await request(app).get(`/api/v1/forum/threads?category_id=${category.id}&sort=hot`);
    expect(String(hot.body.data[0].id)).toBe(String(popular.id));
  });
});

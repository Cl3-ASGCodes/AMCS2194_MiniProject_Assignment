const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { FeedPost } = require('../../src/db/models');

describeDb('Forum and post visibility', () => {
  let admin;
  let owner;
  let stranger;
  let scopedMod;
  let globalMod;

  beforeAll(async () => {
    admin = await makeUser('admin');
    owner = await makeUser('user');
    stranger = await makeUser('user');
    scopedMod = await makeUser('user');
    globalMod = await makeUser('moderator');
  });

  afterAll(async () => {
    await cleanupUsers([admin, owner, stranger, scopedMod, globalMod]);
    await sequelize.close();
  });

  const createCategory = async (user, name) => {
    const r = await request(app).post('/api/v1/forum/categories').set('Authorization', bearer(user))
      .send({ categoryName: `${name} ${Date.now()}`, description: 'test' });
    expect(r.status).toBe(201);
    return r.body.data;
  };

  const createThread = async (categoryId) => {
    const r = await request(app).post('/api/v1/forum/threads').set('Authorization', bearer(owner))
      .send({ categoryId, title: 'Visibility', threadBody: '<p>body</p>' });
    expect(r.status).toBe(201);
    return r.body.data;
  };

  test('hidden thread detail is visible only to the owner, scoped forum roles, and global moderators', async () => {
    const category = await createCategory(owner, 'Visibility');
    const other = await createCategory(admin, 'Other');
    const thread = await createThread(category.id);

    const grant = await request(app).post(`/api/v1/admin/users/${scopedMod.id}/roles`)
      .set('Authorization', bearer(admin))
      .send({ roleName: 'forum_moderator', scopeType: 'forum_category', scopeId: Number(other.id) });
    expect(grant.status).toBe(201);

    const hidden = await request(app).patch(`/api/v1/forum/threads/${thread.id}/moderate`)
      .set('Authorization', bearer(admin))
      .send({ moderationStatus: 'hidden' });
    expect(hidden.status).toBe(200);

    expect((await request(app).get(`/api/v1/forum/threads/${thread.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/v1/forum/threads/${thread.id}`).set('Authorization', bearer(stranger))).status).toBe(404);
    expect((await request(app).get(`/api/v1/forum/threads/${thread.id}`).set('Authorization', bearer(scopedMod))).status).toBe(404);
    expect((await request(app).get(`/api/v1/forum/threads/${thread.id}`).set('Authorization', bearer(owner))).status).toBe(200);
    expect((await request(app).get(`/api/v1/forum/threads/${thread.id}`).set('Authorization', bearer(globalMod))).status).toBe(200);

    const list = await request(app).get(`/api/v1/forum/threads?category_id=${category.id}`).set('Authorization', bearer(stranger));
    expect(list.status).toBe(200);
    expect(list.body.data.some((row) => String(row.id) === String(thread.id))).toBe(false);

    const edit = await request(app).put(`/api/v1/forum/threads/${thread.id}`).set('Authorization', bearer(owner))
      .send({ title: 'Still editable' });
    expect(edit.status).toBe(200);

    const foreignModerate = await request(app).patch(`/api/v1/forum/threads/${thread.id}/moderate`)
      .set('Authorization', bearer(scopedMod))
      .send({ isPinned: true });
    expect(foreignModerate.status).toBe(403);
  });

  test('hidden linked feed posts follow the same visibility rules', async () => {
    const category = await createCategory(owner, 'Posts');
    const thread = await createThread(category.id);
    const post = await FeedPost.create({
      authorId: owner.id,
      postContent: 'hidden post',
      forumCategoryId: category.id,
      forumThreadId: thread.id,
      moderationStatus: 'hidden',
    });

    expect((await request(app).get(`/api/v1/posts/${post.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/v1/posts/${post.id}`).set('Authorization', bearer(stranger))).status).toBe(404);
    expect((await request(app).get(`/api/v1/posts/${post.id}`).set('Authorization', bearer(owner))).status).toBe(200);
    expect((await request(app).get(`/api/v1/posts/${post.id}`).set('Authorization', bearer(globalMod))).status).toBe(200);
  });
});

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

  test('regular verified users own the categories they create', async () => {
    const category = await createCategory(owner, 'OwnedByRegularUser');
    expect(String(category.ownerId)).toBe(String(owner.id));

    const mine = await request(app).get('/api/v1/forum/categories?mine=1').set('Authorization', bearer(owner));
    expect(mine.status).toBe(200);
    expect(mine.body.data.some((row) => String(row.id) === String(category.id))).toBe(true);

    const strangerMine = await request(app).get('/api/v1/forum/categories?mine=1').set('Authorization', bearer(stranger));
    expect(strangerMine.status).toBe(200);
    expect(strangerMine.body.data.some((row) => String(row.id) === String(category.id))).toBe(false);

    const anonMine = await request(app).get('/api/v1/forum/categories?mine=1');
    expect(anonMine.status).toBe(401);
  });

  test('thread list filters by creatorId and owners see their own hidden threads', async () => {
    const category = await createCategory(owner, 'CreatorFilter');
    const ownThread = await createThread(category.id);
    const strangerThreadRes = await request(app).post('/api/v1/forum/threads').set('Authorization', bearer(stranger))
      .send({ categoryId: category.id, title: 'Stranger thread', threadBody: '<p>body</p>' });
    expect(strangerThreadRes.status).toBe(201);

    const hidden = await request(app).patch(`/api/v1/forum/threads/${ownThread.id}/moderate`)
      .set('Authorization', bearer(admin))
      .send({ moderationStatus: 'hidden' });
    expect(hidden.status).toBe(200);

    const ownList = await request(app).get(`/api/v1/forum/threads?creatorId=${owner.id}`).set('Authorization', bearer(owner));
    expect(ownList.status).toBe(200);
    expect(ownList.body.data.some((row) => String(row.id) === String(ownThread.id))).toBe(true);
    expect(ownList.body.data.some((row) => String(row.id) === String(strangerThreadRes.body.data.id))).toBe(false);

    const strangerView = await request(app).get(`/api/v1/forum/threads?creatorId=${owner.id}`).set('Authorization', bearer(stranger));
    expect(strangerView.status).toBe(200);
    expect(strangerView.body.data.some((row) => String(row.id) === String(ownThread.id))).toBe(false);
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

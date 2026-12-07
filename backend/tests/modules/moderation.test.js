const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');

describeDb('Scoped moderation', () => {
  let admin;
  let reporter;
  let author;
  let forumOwner;
  let globalMod;

  beforeAll(async () => {
    admin = await makeUser('admin');
    reporter = await makeUser('user');
    author = await makeUser('user');
    forumOwner = await makeUser('user');
    globalMod = await makeUser('moderator');
  });

  afterAll(async () => {
    await cleanupUsers([admin, reporter, author, forumOwner, globalMod]);
    await sequelize.close();
  });

  const createReport = async (targetType, targetId) => {
    const r = await request(app).post('/api/v1/moderation/reports').set('Authorization', bearer(reporter))
      .send({ targetType, targetId: Number(targetId), category: 'inappropriate', reason: 'please review this carefully' });
    expect(r.status).toBe(201);
    return r.body.data;
  };

  test('reports are scoped to the moderator forum and resolution enforces that scope', async () => {
    const category = await request(app).post('/api/v1/forum/categories').set('Authorization', bearer(forumOwner))
      .send({ categoryName: `Mod cat ${Date.now()}`, description: 'test' });
    expect(category.status).toBe(201);

    const thread = await request(app).post('/api/v1/forum/threads').set('Authorization', bearer(forumOwner))
      .send({ categoryId: category.body.data.id, title: 'Reported thread', threadBody: '<p>body</p>' });
    expect(thread.status).toBe(201);

    const post = await request(app).post('/api/v1/posts').set('Authorization', bearer(author))
      .send({ postContent: 'global post' });
    expect(post.status).toBe(201);

    const threadReport = await createReport('forum_thread', thread.body.data.id);
    const postReport = await createReport('feed_post', post.body.data.id);

    expect((await request(app).get('/api/v1/moderation/reports').set('Authorization', bearer(reporter))).status).toBe(403);

    const scopedList = await request(app).get('/api/v1/moderation/reports').set('Authorization', bearer(forumOwner));
    expect(scopedList.status).toBe(200);
    const scopedIds = scopedList.body.data.map((row) => String(row.id));
    expect(scopedIds).toContain(String(threadReport.id));
    expect(scopedIds).not.toContain(String(postReport.id));

    const forbidden = await request(app).patch(`/api/v1/moderation/reports/${postReport.id}`)
      .set('Authorization', bearer(forumOwner))
      .send({ status: 'resolved' });
    expect(forbidden.status).toBe(403);

    const resolved = await request(app).patch(`/api/v1/moderation/reports/${postReport.id}`)
      .set('Authorization', bearer(admin))
      .send({ status: 'resolved', resolutionNote: 'reviewed' });
    expect(resolved.status).toBe(200);
  });

  test('scoped forum owners cannot moderate global feed posts', async () => {
    const post = await request(app).post('/api/v1/posts').set('Authorization', bearer(author))
      .send({ postContent: 'another global post' });
    expect(post.status).toBe(201);

    const forbidden = await request(app).patch(`/api/v1/moderation/posts/${post.body.data.id}`)
      .set('Authorization', bearer(forumOwner))
      .send({ moderationStatus: 'hidden' });
    expect(forbidden.status).toBe(403);

    const allowed = await request(app).patch(`/api/v1/moderation/posts/${post.body.data.id}`)
      .set('Authorization', bearer(globalMod))
      .send({ moderationStatus: 'hidden' });
    expect(allowed.status).toBe(200);
  });

  test('moderator listing includes forum owners and their scoped roles', async () => {
    const r = await request(app).get('/api/v1/moderation/moderators').set('Authorization', bearer(admin));
    expect(r.status).toBe(200);
    const entry = r.body.data.find((row) => String(row.id) === String(forumOwner.id));
    expect(entry).toBeTruthy();
    expect(entry.forumOwner).toBe(true);
    expect(entry.forums.some((forum) => forum.role === 'forum_owner')).toBe(true);
  });
});

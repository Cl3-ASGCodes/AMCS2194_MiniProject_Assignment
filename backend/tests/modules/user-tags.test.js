const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { resolveUserId } = require('../../src/modules/users/userTag');

describeDb('User tags (@username entry surfaces)', () => {
  let owner;
  let stranger;
  let postId;
  let artworkId;

  beforeAll(async () => {
    owner = await makeUser('user');
    stranger = await makeUser('user');

    const post = await request(app).post('/api/v1/posts').set('Authorization', bearer(owner))
      .send({ postContent: `tag filter post ${Date.now()}` });
    expect(post.status).toBe(201);
    postId = post.body.data.id;

    const artwork = await request(app).post('/api/v1/artworks').set('Authorization', bearer(owner))
      .send({ title: `Tag artwork ${Date.now()}`, mediaUrl: 'https://example.com/tag.png', tags: 'test', visibility: 'public' });
    expect(artwork.status).toBe(201);
    artworkId = artwork.body.data.id;
  });

  afterAll(async () => {
    await cleanupUsers([owner, stranger]);
    await sequelize.close();
  });

  test('resolver accepts bare tag, @tag, legacy id, and self', async () => {
    expect(await resolveUserId(owner.username)).toBe(Number(owner.id));
    expect(await resolveUserId(`@${owner.username}`)).toBe(Number(owner.id));
    expect(await resolveUserId(owner.username.toUpperCase())).toBe(Number(owner.id));
    expect(await resolveUserId(String(owner.id))).toBe(Number(owner.id));
    expect(await resolveUserId('self', owner.id)).toBe(Number(owner.id));
    await expect(resolveUserId('no_such_user_xyz')).rejects.toMatchObject({ status: 404 });
    await expect(resolveUserId('self')).rejects.toMatchObject({ status: 401 });
  });

  test('posts list filters identically by tag, @tag, self, and legacy id', async () => {
    for (const [query, auth] of [
      [`author=${owner.username}`, null],
      [`author=@${owner.username}`, null],
      [`authorId=${owner.id}`, null],
      ['author=self', bearer(owner)],
    ]) {
      let req = request(app).get(`/api/v1/posts?${query}`);
      if (auth) req = req.set('Authorization', auth);
      const r = await req;
      expect(r.status).toBe(200);
      expect((r.body.data || []).some((row) => String(row.id) === String(postId))).toBe(true);
    }
    const unknown = await request(app).get('/api/v1/posts?author=no_such_user_xyz');
    expect(unknown.status).toBe(404);
  });

  test('artworks list filters by creator tag', async () => {
    const byTag = await request(app).get(`/api/v1/artworks?creator=${owner.username}`);
    expect(byTag.status).toBe(200);
    expect((byTag.body.rows || []).some((row) => String(row.id) === String(artworkId))).toBe(true);

    const byId = await request(app).get(`/api/v1/artworks?creatorId=${owner.id}`);
    expect(byId.status).toBe(200);
    expect(byId.body.meta.total).toBe(byTag.body.meta.total);
  });

  test('unknown creator tag on contents returns a clean 404', async () => {
    const r = await request(app).get('/api/v1/contents?creator=no_such_user_xyz');
    expect(r.status).toBe(404);
  });

  test('messages accept a tag in the path', async () => {
    const send = await request(app).post(`/api/v1/messages/${owner.username}`)
      .set('Authorization', bearer(stranger)).send({ messageBody: 'hello by tag' });
    expect(send.status).toBe(201);

    const list = await request(app).get(`/api/v1/messages/@${stranger.username}`)
      .set('Authorization', bearer(owner));
    expect(list.status).toBe(200);
    const rows = list.body.data?.rows || list.body.rows || [];
    expect(rows.some((m) => m.messageBody === 'hello by tag')).toBe(true);
  });

  test('user report accepts a tag target and rejects short reasons with 400', async () => {
    const short = await request(app).post('/api/v1/reports').set('Authorization', bearer(stranger))
      .send({ targetType: 'user', targetId: owner.username, category: 'other', reason: 'ab' });
    expect(short.status).toBe(400);
    expect(short.body.error.code).toBe('VALIDATION');
    expect(short.body.error.details.some((d) => d.path?.includes('reason'))).toBe(true);

    const ok = await request(app).post('/api/v1/reports').set('Authorization', bearer(stranger))
      .send({ targetType: 'user', targetId: `@${owner.username}`, category: 'other', reason: 'harassment in direct messages' });
    expect(ok.status).toBe(201);
    expect(String(ok.body.data.reportedUserId)).toBe(String(owner.id));
  });
});

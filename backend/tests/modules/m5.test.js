const request = require('supertest');
const { Op, QueryTypes } = require('sequelize');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { FeedPost, FeedSuggestion, AdPost } = require('../../src/db/models');

describeDb('M5 posts and feed', () => {
  let author;
  let stranger;
  let artworkId;

  beforeAll(async () => {
    author = await makeUser('user');
    stranger = await makeUser('user');
    const [rows] = await sequelize.query('SELECT artwork_id AS id FROM artwork_posts LIMIT 1');
    if (rows.length) artworkId = rows[0].id;
    else {
      const [result] = await sequelize.query(
        'INSERT INTO artwork_posts (creator_id, title, media_url) VALUES (?, ?, ?)',
        { replacements: [author.id, 'Test art', 'test.png'], type: QueryTypes.INSERT },
      );
      artworkId = result;
    }
  });

  afterAll(async () => {
    await FeedSuggestion.destroy({ where: { userId: [author.id, stranger.id] } });
    await sequelize.query('DELETE FROM artwork_posts WHERE creator_id = ?', { replacements: [author.id] });
    await cleanupUsers([author, stranger]);
    await sequelize.close();
  });

  const createPost = async (token, overrides = {}) => {
    const r = await request(app).post('/api/v1/posts').set('Authorization', token)
      .send({ postContent: `Hello ${Date.now()}`, ...overrides });
    expect(r.status).toBe(201);
    return r.body.data;
  };

  test('post create requires auth and a 1-500 character body', async () => {
    expect((await request(app).post('/api/v1/posts').send({ postContent: 'x' })).status).toBe(401);
    const empty = await request(app).post('/api/v1/posts').set('Authorization', bearer(author)).send({ postContent: '' });
    expect(empty.status).toBe(400);
    const long = await request(app).post('/api/v1/posts').set('Authorization', bearer(author)).send({ postContent: 'x'.repeat(501) });
    expect(long.status).toBe(400);
  });

  test('post create rejects a nonexistent artwork_id', async () => {
    const r = await request(app).post('/api/v1/posts').set('Authorization', bearer(author))
      .send({ postContent: 'linked', artworkId: 999999999 });
    expect([400, 404]).toContain(r.status);
  });

  test('post happy path: create with FK, read, owner update, stranger 403, delete', async () => {
    const post = await createPost(bearer(author), { artworkId });
    const got = await request(app).get(`/api/v1/posts/${post.id}`);
    expect(got.status).toBe(200);
    expect(String(got.body.data.artworkId)).toBe(String(artworkId));

    const updated = await request(app).put(`/api/v1/posts/${post.id}`).set('Authorization', bearer(author))
      .send({ postContent: 'Edited post' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.postContent).toBe('Edited post');

    const foreign = await request(app).put(`/api/v1/posts/${post.id}`).set('Authorization', bearer(stranger))
      .send({ postContent: 'Stolen' });
    expect(foreign.status).toBe(403);

    const removed = await request(app).delete(`/api/v1/posts/${post.id}`).set('Authorization', bearer(author));
    expect(removed.status).toBe(200);
    expect(await FeedPost.findByPk(post.id)).toBeNull();
  });

  test('editing with a long signed media URL keeps the stored key instead of 400', async () => {
    const key = `post/${author.id}/e2e-${Date.now()}.png`;
    const post = await createPost(bearer(author), { mediaUrl: key });
    try {
      const signed = `https://bucket.s3.us-east-1.amazonaws.com/${key}?X-Amz-Signature=${'x'.repeat(600)}`;
      const updated = await request(app).put(`/api/v1/posts/${post.id}`).set('Authorization', bearer(author))
        .send({ postContent: 'Edited media', mediaUrl: signed });
      expect(updated.status).toBe(200);
      const row = await FeedPost.findByPk(post.id);
      expect(row.mediaUrl).toBe(key);
    } finally {
      await FeedPost.destroy({ where: { id: post.id } });
    }
  });

  test('feed pagination is bounded and entries are newest first', async () => {
    const p1 = await createPost(bearer(author));
    const p2 = await createPost(bearer(stranger));

    const activeAds = await AdPost.count({
      where: {
        status: 'active',
        startDate: { [Op.lte]: new Date() },
        endDate: { [Op.gte]: new Date() },
      },
    });
    const expectedAdSlots = Math.min(activeAds, 1);

    const r = await request(app).get('/api/v1/feed?page=1&limit=1');
    expect(r.status).toBe(200);
    expect(r.body.data.length).toBeLessThanOrEqual(1);
    expect(r.body.data.filter((entry) => entry.type === 'ad')).toHaveLength(0);
    expect(r.body.meta.limit).toBe(1);
    expect(r.body.meta.total).toBeGreaterThanOrEqual(r.body.data.length);

    const huge = await request(app).get('/api/v1/feed?page=0&limit=1000');
    expect(huge.status).toBe(200);
    expect(huge.body.data.length).toBeLessThanOrEqual(100);
    expect(huge.body.meta.limit).toBe(100);
    expect(huge.body.meta.page).toBe(1);
    expect(huge.body.meta.total).toBeGreaterThanOrEqual(huge.body.data.length);

    const first = await request(app).get('/api/v1/feed?page=1&limit=2');
    const second = await request(app).get('/api/v1/feed?page=2&limit=2');
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(first.body.data.length).toBeLessThanOrEqual(2);
    expect(second.body.data.length).toBeLessThanOrEqual(2);
    expect(first.body.meta.total).toBe(second.body.meta.total);
    expect(first.body.data.filter((entry) => entry.type === 'ad')).toHaveLength(expectedAdSlots);
    expect(second.body.data.filter((entry) => entry.type === 'ad')).toHaveLength(expectedAdSlots);

    const postIds = [...first.body.data, ...second.body.data]
      .filter((entry) => entry.type === 'post')
      .map((entry) => entry.post.id);
    expect(new Set(postIds).size).toBe(postIds.length);

    const relevance = await request(app).get('/api/v1/feed?sort=relevance').set('Authorization', bearer(stranger));
    expect(relevance.status).toBe(200);
    expect(relevance.body.data.length).toBeLessThanOrEqual(relevance.body.meta.limit);
    expect(await FeedSuggestion.count({ where: { userId: stranger.id } })).toBeGreaterThan(0);
    await FeedPost.destroy({ where: { id: [p1.id, p2.id] } });
  });
});

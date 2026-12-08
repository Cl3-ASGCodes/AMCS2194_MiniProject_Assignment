const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { FeedPost, Follow } = require('../../src/db/models');
const { invalidateContentCache } = require('../../src/services/cache');

describeDb('Feed following filter and post search', () => {
  let viewer;
  let followed;
  let stranger;
  let followedPost;
  let strangerPost;
  let marker;

  beforeAll(async () => {
    await invalidateContentCache();
    marker = `UX${Date.now()}`;
    viewer = await makeUser('user');
    followed = await makeUser('user');
    stranger = await makeUser('user');
    [followedPost, strangerPost] = await FeedPost.bulkCreate([
      { authorId: followed.id, postContent: `${marker} followed` },
      { authorId: stranger.id, postContent: `${marker} stranger` },
    ]);
    await Follow.create({ followerId: viewer.id, followingId: followed.id });
  });

  afterAll(async () => {
    await FeedPost.destroy({ where: { id: [followedPost.id, strangerPost.id] } });
    await Follow.destroy({ where: { followerId: viewer.id } });
    await cleanupUsers([viewer, followed, stranger]);
    await sequelize.close();
  });

  test('following requires auth and only shows followed authors', async () => {
    const anonymous = await request(app).get('/api/v1/feed?following=1');
    expect(anonymous.status).toBe(401);

    const all = await request(app).get('/api/v1/feed?limit=50').set('Authorization', bearer(viewer));
    expect(all.status).toBe(200);
    const allIds = all.body.data.filter((entry) => entry.type === 'post').map((entry) => String(entry.post.id));
    expect(allIds).toContain(String(followedPost.id));
    expect(allIds).toContain(String(strangerPost.id));

    const following = await request(app).get('/api/v1/feed?following=true&limit=50').set('Authorization', bearer(viewer));
    expect(following.status).toBe(200);
    const ids = following.body.data.filter((entry) => entry.type === 'post').map((entry) => String(entry.post.id));
    expect(ids).toContain(String(followedPost.id));
    expect(ids).not.toContain(String(strangerPost.id));
    expect(following.body.meta).toMatchObject({ page: 1, limit: 50 });
  });

  test('following with no followed users returns no posts', async () => {
    const r = await request(app).get('/api/v1/feed?following=1&limit=50').set('Authorization', bearer(stranger));
    expect(r.status).toBe(200);
    const ids = r.body.data.filter((entry) => entry.type === 'post').map((entry) => String(entry.post.id));
    expect(ids).not.toContain(String(followedPost.id));
    expect(ids).not.toContain(String(strangerPost.id));
  });

  test('post list q filters by postContent and keeps visibility', async () => {
    // The public post list is global, not scoped to followed authors, so both
    // matching posts must be returned regardless of the viewer's follows.
    const found = await request(app).get(`/api/v1/posts?q=${marker}`).set('Authorization', bearer(viewer));
    expect(found.status).toBe(200);
    const ids = found.body.data.map((post) => String(post.id));
    expect(ids).toContain(String(followedPost.id));
    expect(ids).toContain(String(strangerPost.id));

    const hidden = await FeedPost.create({
      authorId: stranger.id,
      postContent: `${marker} hidden`,
      moderationStatus: 'hidden',
    });
    try {
      const visible = await request(app).get(`/api/v1/posts?q=${marker}`).set('Authorization', bearer(viewer));
      expect(visible.status).toBe(200);
      const visibleIds = visible.body.data.map((post) => String(post.id));
      expect(visibleIds).toContain(String(followedPost.id));
      expect(visibleIds).toContain(String(strangerPost.id));
      expect(visibleIds).not.toContain(String(hidden.id));
    } finally {
      await hidden.destroy();
    }

    const missing = await request(app).get('/api/v1/posts?q=definitely-not-present');
    expect(missing.status).toBe(200);
    expect(missing.body.data).toHaveLength(0);
    expect((await request(app).get('/api/v1/posts?q=')).status).toBe(400);
  });
});

const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { FeedPost, ForumThread } = require('../../src/db/models');

describeDb('Engagement APIs', () => {
  let author;
  let other;
  let third;
  let admin;
  let post;
  let category;
  let thread;

  beforeAll(async () => {
    author = await makeUser('creator');
    other = await makeUser('user');
    third = await makeUser('user');
    admin = await makeUser('admin');
    const created = await request(app).post('/api/v1/posts').set('Authorization', bearer(author))
      .send({ postContent: 'Engagement test post body for likes comments and shares' });
    expect(created.status).toBe(201);
    post = created.body.data;
    const categoryResponse = await request(app).post('/api/v1/forum/categories').set('Authorization', bearer(author))
      .send({ categoryName: `Engagement ${Date.now()}` });
    expect(categoryResponse.status).toBe(201);
    category = categoryResponse.body.data;
    const threadResponse = await request(app).post('/api/v1/forum/threads').set('Authorization', bearer(author))
      .send({ categoryId: category.id, title: 'Engagement thread', threadBody: 'Thread body for engagement' });
    expect(threadResponse.status).toBe(201);
    thread = threadResponse.body.data;
  });

  afterAll(async () => {
    await FeedPost.destroy({ where: { id: post.id } });
    await ForumThread.destroy({ where: { id: thread.id } });
    await cleanupUsers([author, other, third, admin]);
    await sequelize.close();
  });

  test('rejects unsupported targets and anonymous writes', async () => {
    expect((await request(app).get('/api/v1/comments?targetType=unknown&targetId=1')).status).toBe(400);
    expect((await request(app).put('/api/v1/likes').send({ targetType: 'unknown', targetId: 1 })).status).toBe(401);
    expect((await request(app).get('/api/v1/comments?targetType=feed_post')).status).toBe(400);
  });

  test('likes are idempotent and removable', async () => {
    const body = { targetType: 'feed_post', targetId: post.id };
    const first = await request(app).put('/api/v1/likes').set('Authorization', bearer(other)).send(body);
    expect(first.status).toBe(200);
    expect(first.body.data).toMatchObject({ liked: true, likeCount: 1 });
    const second = await request(app).put('/api/v1/likes').set('Authorization', bearer(other)).send(body);
    expect(second.status).toBe(200);
    expect(second.body.data.likeCount).toBe(1);
    expect(second.body.data.likeId).toBeDefined();

    const removed = await request(app).delete('/api/v1/likes').set('Authorization', bearer(other)).send(body);
    expect(removed.status).toBe(200);
    expect(removed.body.data).toMatchObject({ liked: false, likeCount: 0 });
    const removedAgain = await request(app).delete('/api/v1/likes').set('Authorization', bearer(other)).send(body);
    expect(removedAgain.body.data.likeCount).toBe(0);
  });

  test('self-follow is rejected and follows are idempotent', async () => {
    const self = await request(app).put(`/api/v1/follows/${other.id}`).set('Authorization', bearer(other));
    expect(self.status).toBe(400);
    const follow = await request(app).put(`/api/v1/follows/${author.id}`).set('Authorization', bearer(other));
    expect(follow.status).toBe(200);
    expect(follow.body.data).toMatchObject({ following: true, followingId: author.id });
    const again = await request(app).put(`/api/v1/follows/${author.id}`).set('Authorization', bearer(other));
    expect(again.body.data.following).toBe(true);
    const access = await request(app).get(`/api/v1/creators/${author.id}/access`).set('Authorization', bearer(other));
    expect(access.body.data.following).toBe(true);
    expect(access.body.data.followerCount).toBeGreaterThanOrEqual(1);
    const unfollow = await request(app).delete(`/api/v1/follows/${author.id}`).set('Authorization', bearer(other));
    expect(unfollow.body.data.following).toBe(false);
  });

  test('comments support one-level replies and owner deletion only', async () => {
    const created = await request(app).post('/api/v1/comments').set('Authorization', bearer(other)).send({
      targetType: 'feed_post', targetId: post.id, body: 'A useful comment <script>alert(1)</script>',
    });
    expect(created.status).toBe(201);
    const comment = created.body.data;
    expect(comment.body).not.toContain('<script>');
    expect(comment.author.username).toBe(other.username);
    expect(comment.likedByMe).toBe(false);

    const reply = await request(app).post('/api/v1/comments').set('Authorization', bearer(author)).send({
      targetType: 'feed_post', targetId: post.id, body: 'Owner reply', parentId: comment.id,
    });
    expect(reply.status).toBe(201);
    expect(reply.body.data.parentId).toBe(comment.id);

    const nested = await request(app).post('/api/v1/comments').set('Authorization', bearer(other)).send({
      targetType: 'feed_post', targetId: post.id, body: 'Nested reply', parentId: reply.body.data.id,
    });
    expect(nested.status).toBe(400);

    const listed = await request(app).get(`/api/v1/comments?targetType=feed_post&targetId=${post.id}`);
    expect(listed.status).toBe(200);
    expect(listed.body.data.length).toBeGreaterThanOrEqual(2);

    const forbidden = await request(app).delete(`/api/v1/comments/${comment.id}`).set('Authorization', bearer(third));
    expect(forbidden.status).toBe(403);
    const deleted = await request(app).delete(`/api/v1/comments/${comment.id}`).set('Authorization', bearer(other));
    expect(deleted.status).toBe(200);
    expect(deleted.body.data.deleted).toBe(true);
  });

  test('shares are recorded and reflected in post counts', async () => {
    const comment = await request(app).post('/api/v1/comments').set('Authorization', bearer(third)).send({
      targetType: 'feed_post', targetId: post.id, body: 'Another comment for counts',
    });
    expect(comment.status).toBe(201);
    const shared = await request(app).post(`/api/v1/posts/${post.id}/share`).set('Authorization', bearer(other))
      .send({ comment: 'Sharing this' });
    expect(shared.status).toBe(201);
    expect(shared.body.data.shareCount).toBeGreaterThanOrEqual(1);
    const detail = await request(app).get(`/api/v1/posts/${post.id}`).set('Authorization', bearer(other));
    expect(detail.status).toBe(200);
    expect(detail.body.data.shareCount).toBeGreaterThanOrEqual(1);
    expect(detail.body.data.commentCount).toBeGreaterThanOrEqual(1);
    expect(detail.body.data.likedByMe).toBe(false);
  });

  test('forum replies are listed with authors and deletable by owner/admin', async () => {
    const reply = await request(app).post(`/api/v1/forum/threads/${thread.id}/replies`)
      .set('Authorization', bearer(other)).send({ body: 'Forum reply body' });
    expect(reply.status).toBe(201);
    const listed = await request(app).get(`/api/v1/forum/threads/${thread.id}/replies`);
    expect(listed.status).toBe(200);
    expect(listed.body.data.some((row) => row.body === 'Forum reply body' && row.author.username === other.username)).toBe(true);

    const forbidden = await request(app)
      .delete(`/api/v1/forum/threads/${thread.id}/replies/${reply.body.data.id}`).set('Authorization', bearer(third));
    expect(forbidden.status).toBe(403);
    const deleted = await request(app)
      .delete(`/api/v1/forum/threads/${thread.id}/replies/${reply.body.data.id}`).set('Authorization', bearer(admin));
    expect(deleted.status).toBe(200);
    expect(deleted.body.data.deleted).toBe(true);
  });

  test('forum replies support one nested level and locked threads reject replies', async () => {
    const root = await request(app).post(`/api/v1/forum/threads/${thread.id}/replies`)
      .set('Authorization', bearer(other)).send({ body: 'Root forum reply' });
    expect(root.status).toBe(201);
    expect(root.body.data.parentId).toBeNull();

    const child = await request(app).post(`/api/v1/forum/threads/${thread.id}/replies`)
      .set('Authorization', bearer(third)).send({ body: 'Nested forum reply', parentId: root.body.data.id });
    expect(child.status).toBe(201);
    expect(String(child.body.data.parentId)).toBe(String(root.body.data.id));

    const tooDeep = await request(app).post(`/api/v1/forum/threads/${thread.id}/replies`)
      .set('Authorization', bearer(other)).send({ body: 'Too deep', parentId: child.body.data.id });
    expect(tooDeep.status).toBe(400);

    const locked = await request(app).patch(`/api/v1/forum/threads/${thread.id}/moderate`)
      .set('Authorization', bearer(admin)).send({ isLocked: true });
    expect(locked.status).toBe(200);
    const blocked = await request(app).post(`/api/v1/forum/threads/${thread.id}/replies`)
      .set('Authorization', bearer(other)).send({ body: 'Locked thread reply' });
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('THREAD_LOCKED');
    await request(app).patch(`/api/v1/forum/threads/${thread.id}/moderate`)
      .set('Authorization', bearer(admin)).send({ isLocked: false });
  });
});

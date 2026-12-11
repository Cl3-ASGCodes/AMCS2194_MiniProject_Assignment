const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { Content, Chapter, Follow, SubscriptionTier, UserSubscription } = require('../../src/db/models');

describeDb('Content library', () => {
  let followedCreator;
  let subscribedCreator;
  let reader;
  let stranger;
  let followedContent;
  let subscribedContent;
  let draftContent;
  let tier;
  const contentIds = [];

  const createContent = async (creator, title, { type = 'comic', chapters = 0, status = 'published' } = {}) => {
    const response = await request(app)
      .post('/api/v1/contents')
      .set('Authorization', bearer(creator))
      .send({ title, contentType: type, status });

    expect(response.status).toBe(201);
    const content = response.body.data;
    contentIds.push(content.id);

    for (let index = 1; index <= chapters; index += 1) {
      const chapter = await request(app)
        .post(`/api/v1/contents/${content.id}/chapters`)
        .set('Authorization', bearer(creator))
        .send({ chapterNumber: index, title: `Chapter ${index}`, contentBody: `Body ${index}` });
      expect(chapter.status).toBe(201);
    }

    return content;
  };

  beforeAll(async () => {
    followedCreator = await makeUser('creator');
    subscribedCreator = await makeUser('creator');
    reader = await makeUser('user');
    stranger = await makeUser('user');

    const stamp = Date.now();
    followedContent = await createContent(followedCreator, `Followed library ${stamp}`, { chapters: 2 });
    subscribedContent = await createContent(subscribedCreator, `Subscribed library ${stamp}`, { type: 'novel', chapters: 1 });
    draftContent = await createContent(followedCreator, `Draft library ${stamp}`, { status: 'draft' });

    await Follow.create({ followerId: reader.id, followingId: followedCreator.id });

    const tierResponse = await request(app)
      .post('/api/v1/tiers')
      .set('Authorization', bearer(subscribedCreator))
      .send({ tierName: `Library tier ${stamp}`, price: 5, billingCycle: 'monthly', currency: 'USD' });
    expect(tierResponse.status).toBe(201);
    tier = tierResponse.body.data;

    await UserSubscription.create({
      userId: reader.id,
      tierId: tier.id,
      status: 'active',
      startDate: new Date(),
      endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });
  });

  afterAll(async () => {
    await UserSubscription.destroy({ where: { userId: [reader.id, stranger.id] } });
    await Follow.destroy({ where: { followerId: [reader.id, stranger.id] } });
    await SubscriptionTier.destroy({ where: { id: tier?.id ?? -1 } });
    if (contentIds.length) {
      await Chapter.destroy({ where: { contentId: contentIds } });
      await Content.destroy({ where: { id: contentIds } });
    }
    await cleanupUsers([followedCreator, subscribedCreator, reader, stranger]);
    await sequelize.close();
  });

  test('returns content from followed and subscribed creators', async () => {
    const response = await request(app)
      .get('/api/v1/contents/library?limit=50')
      .set('Authorization', bearer(reader));

    expect(response.status).toBe(200);
    const ids = response.body.data.map((row) => row.id);
    expect(ids).toEqual(expect.arrayContaining([followedContent.id, subscribedContent.id]));

    const followed = response.body.data.find((row) => row.id === followedContent.id);
    expect(followed.chapterCount).toBe(2);
    expect(followed.creator).toMatchObject({ id: followedCreator.id, username: followedCreator.username });
  });

  test('does not include content from creators the user does not support', async () => {
    const response = await request(app)
      .get('/api/v1/contents/library?limit=50')
      .set('Authorization', bearer(stranger));

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
    expect(response.body.meta.total).toBe(0);
  });

  test('supports q and type filters inside the library', async () => {
    const searched = await request(app)
      .get(`/api/v1/contents/library?q=${encodeURIComponent('Subscribed library')}`)
      .set('Authorization', bearer(reader));
    expect(searched.status).toBe(200);
    expect(searched.body.data.map((row) => row.id)).toEqual([subscribedContent.id]);

    const typed = await request(app)
      .get('/api/v1/contents/library?type=novel')
      .set('Authorization', bearer(reader));
    expect(typed.status).toBe(200);
    expect(typed.body.data.map((row) => row.id)).toEqual([subscribedContent.id]);
  });

  test('requires authentication', async () => {
    const response = await request(app).get('/api/v1/contents/library');
    expect(response.status).toBe(401);
  });

  test('creator listing their own works (creatorId=self) also sees drafts', async () => {
    const response = await request(app)
      .get(`/api/v1/contents?creatorId=${followedCreator.id}&limit=50`)
      .set('Authorization', bearer(followedCreator));

    expect(response.status).toBe(200);
    const ids = response.body.data.map((row) => row.id);
    expect(ids).toEqual(expect.arrayContaining([followedContent.id, draftContent.id]));
  });

  test('creator can filter their own list by status', async () => {
    const response = await request(app)
      .get(`/api/v1/contents?creatorId=${followedCreator.id}&status=draft&limit=50`)
      .set('Authorization', bearer(followedCreator));

    expect(response.status).toBe(200);
    const ids = response.body.data.map((row) => row.id);
    expect(ids).toContain(draftContent.id);
    expect(ids).not.toContain(followedContent.id);
  });

  test('strangers never see drafts via creatorId or status filters', async () => {
    const byCreator = await request(app)
      .get(`/api/v1/contents?creatorId=${followedCreator.id}&limit=50`)
      .set('Authorization', bearer(stranger));
    expect(byCreator.status).toBe(200);
    expect(byCreator.body.data.map((row) => row.id)).not.toContain(draftContent.id);

    const byStatus = await request(app)
      .get('/api/v1/contents?status=draft&limit=50')
      .set('Authorization', bearer(stranger));
    expect(byStatus.status).toBe(200);
    expect(byStatus.body.data.map((row) => row.id)).not.toContain(draftContent.id);
    expect(byStatus.body.data.every((row) => row.status === 'published')).toBe(true);
  });

  test('browse list returns chapter counts and creator identity', async () => {
    const response = await request(app)
      .get(`/api/v1/contents?q=${encodeURIComponent('Followed library')}&limit=5`);

    expect(response.status).toBe(200);
    const row = response.body.data.find((item) => item.id === followedContent.id);
    expect(row).toMatchObject({
      chapterCount: 2,
      creator: { id: followedCreator.id, username: followedCreator.username },
    });
  });
});

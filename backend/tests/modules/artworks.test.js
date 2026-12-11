const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { Artwork } = require('../../src/db/models');

jest.setTimeout(30000);

describeDb('Artworks gallery', () => {
  let creator;
  let created;

  beforeAll(async () => {
    creator = await makeUser('user');
  });

  afterAll(async () => {
    if (created) await Artwork.destroy({ where: { id: created.id } });
    await cleanupUsers([creator]);
    await sequelize.close();
  });

  test('list returns resolved media URLs and creator identity', async () => {
    const r = await request(app).get('/api/v1/artworks?limit=3');

    expect(r.status).toBe(200);
    expect(r.body.rows.length).toBeLessThanOrEqual(3);
    expect(r.body.meta.total).toBeGreaterThan(0);
    const row = r.body.rows[0];
    expect(row.mediaUrl).toMatch(/^https?:\/\//);
    expect(row.creator).toMatchObject({ id: expect.anything(), username: expect.any(String) });
  });

  test('get by id returns the artwork with its creator', async () => {
    const list = await request(app).get('/api/v1/artworks?limit=1');
    const { id } = list.body.rows[0];

    const r = await request(app).get(`/api/v1/artworks/${id}`);

    expect(r.status).toBe(200);
    expect(r.body.data.id).toBe(id);
    expect(r.body.data.creator.username).toBeTruthy();
  });

  test('a signed-in user can create an artwork and read it back', async () => {
    const title = `Artwork test ${Date.now()}`;
    const response = await request(app).post('/api/v1/artworks').set('Authorization', bearer(creator))
      .send({ title, mediaUrl: 'https://example.com/artwork.png', tags: 'test', visibility: 'public' });

    expect(response.status).toBe(201);
    created = response.body.data;
    expect(created.title).toBe(title);
    expect(created.mediaUrl).toBe('https://example.com/artwork.png');

    const detail = await request(app).get(`/api/v1/artworks/${created.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.title).toBe(title);
  });

  test('owner listing own artworks sees private rows; anonymous and other users do not', async () => {
    const title = `Private artwork ${Date.now()}`;
    const create = await request(app).post('/api/v1/artworks').set('Authorization', bearer(creator))
      .send({ title, mediaUrl: 'https://example.com/private.png', tags: 'test', visibility: 'private' });
    expect(create.status).toBe(201);
    const target = create.body.data;
    const other = await makeUser('user');

    try {
      const own = await request(app).get(`/api/v1/artworks?creatorId=${creator.id}`).set('Authorization', bearer(creator));
      expect(own.status).toBe(200);
      expect(own.body.rows.some((row) => row.id === target.id)).toBe(true);

      const anon = await request(app).get(`/api/v1/artworks?creatorId=${creator.id}`);
      expect(anon.body.rows.some((row) => row.id === target.id)).toBe(false);

      const stranger = await request(app).get(`/api/v1/artworks?creatorId=${creator.id}`).set('Authorization', bearer(other));
      expect(stranger.body.rows.some((row) => row.id === target.id)).toBe(false);
    } finally {
      await Artwork.destroy({ where: { id: target.id } });
      await cleanupUsers([other]);
    }
  });

  test('editing with a long signed media URL keeps the stored key instead of 400', async () => {
    const key = `artworks/edit-${Date.now()}.png`;
    const create = await request(app).post('/api/v1/artworks').set('Authorization', bearer(creator))
      .send({ title: 'Edit target', mediaUrl: key, tags: 'test', visibility: 'public' });
    expect(create.status).toBe(201);
    const target = create.body.data;

    try {
      const signed = `https://test-bucket.s3.us-east-1.amazonaws.com/${key}?X-Amz-Signature=${'x'.repeat(600)}`;
      const patch = await request(app).patch(`/api/v1/artworks/${target.id}`).set('Authorization', bearer(creator))
        .send({ title: 'Edited title', mediaUrl: signed });

      expect(patch.status).toBe(200);
      expect(patch.body.data.title).toBe('Edited title');
      // The stored key is kept (serializer resolves it to a fresh URL);
      // the resubmitted expiring signature must not be persisted.
      expect(patch.body.data.mediaUrl).toContain(key);
      expect(patch.body.data.mediaUrl).not.toContain('x'.repeat(600));
    } finally {
      await Artwork.destroy({ where: { id: target.id } });
    }
  });
});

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
});

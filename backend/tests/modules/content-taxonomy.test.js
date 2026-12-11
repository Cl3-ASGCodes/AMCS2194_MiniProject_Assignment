const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { Content, Chapter, Tagging } = require('../../src/db/models');

describeDb('Content genres and tags', () => {
  let creator;
  let reader;
  let fantasyContent;
  let mysteryContent;
  const contentIds = [];
  const stamp = `${Date.now()}`;
  const uniqueTag = `taxo-${stamp}`;
  const genreSlugs = (content) => (content.genres || []).map((g) => g.slug);
  const tagSlugs = (content) => (content.tags || []).map((t) => t.slug);

  const createContent = async (title, body = {}) => {
    const response = await request(app)
      .post('/api/v1/contents')
      .set('Authorization', bearer(creator))
      .send({ title, contentType: 'novel', status: 'published', ...body });

    expect(response.status).toBe(201);
    const content = response.body.data;
    contentIds.push(content.id);
    return content;
  };

  beforeAll(async () => {
    creator = await makeUser('creator');
    reader = await makeUser('user');

    fantasyContent = await createContent(`Taxonomy fantasy ${stamp}`, {
      genres: ['Fantasy', 'sci-fi'],
      tags: [uniqueTag, 'shared-tag'],
    });
    mysteryContent = await createContent(`Taxonomy mystery ${stamp}`, {
      genres: ['Mystery'],
      tags: ['shared-tag'],
    });
  });

  afterAll(async () => {
    if (contentIds.length) {
      await Tagging.destroy({ where: { taggableType: 'content', taggableId: contentIds } });
      await Chapter.destroy({ where: { contentId: contentIds } });
      await Content.destroy({ where: { id: contentIds } });
    }
    await cleanupUsers([creator, reader]);
    await sequelize.close();
  });

  test('create response carries canonical genres and free-form tags', async () => {
    expect(genreSlugs(fantasyContent)).toEqual(expect.arrayContaining(['fantasy', 'sci-fi']));
    expect(fantasyContent.genres.find((g) => g.slug === 'sci-fi')?.name).toBe('Sci-Fi');
    expect(tagSlugs(fantasyContent)).toEqual(expect.arrayContaining([uniqueTag, 'shared-tag']));
  });

  test('filters the library catalogue by genre and by tag', async () => {
    const byGenre = await request(app).get(`/api/v1/contents?genre=fantasy&q=${encodeURIComponent(`Taxonomy fantasy ${stamp}`)}`);
    expect(byGenre.status).toBe(200);
    expect(byGenre.body.data.map((row) => row.id)).toEqual([fantasyContent.id]);

    const byTag = await request(app).get(`/api/v1/contents?tag=${uniqueTag}`);
    expect(byTag.status).toBe(200);
    expect(byTag.body.data.map((row) => row.id)).toContain(fantasyContent.id);
    expect(byTag.body.data.map((row) => row.id)).not.toContain(mysteryContent.id);

    const combined = await request(app).get(`/api/v1/contents?genre=mystery&tag=shared-tag&q=${encodeURIComponent(`Taxonomy mystery ${stamp}`)}`);
    expect(combined.status).toBe(200);
    expect(combined.body.data.map((row) => row.id)).toEqual([mysteryContent.id]);
  });

  test('unknown genre matches nothing instead of everything', async () => {
    const response = await request(app).get(`/api/v1/contents?genre=not-a-genre&q=${encodeURIComponent(`Taxonomy fantasy ${stamp}`)}`);
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
  });

  test('facets list canonical genres with counts and used tags', async () => {
    const response = await request(app).get('/api/v1/contents/facets');
    expect(response.status).toBe(200);

    const { genres, tags } = response.body.data;
    const fantasy = genres.find((g) => g.slug === 'fantasy');
    expect(fantasy).toMatchObject({ name: 'Fantasy' });
    expect(fantasy.count).toBeGreaterThanOrEqual(1);
    expect(genres.some((g) => g.slug === 'comedy' && g.count === 0)).toBe(true);
    expect(tags.find((t) => t.slug === uniqueTag)?.count).toBeGreaterThanOrEqual(1);
  });

  test('update replaces the genre and tag sets', async () => {
    const response = await request(app)
      .patch(`/api/v1/contents/${fantasyContent.id}`)
      .set('Authorization', bearer(creator))
      .send({ genres: ['Horror'], tags: ['replaced-tag'] });

    expect(response.status).toBe(200);
    expect(genreSlugs(response.body.data)).toEqual(['horror']);
    expect(tagSlugs(response.body.data)).toEqual(['replaced-tag']);

    const stale = await request(app).get(`/api/v1/contents?tag=${uniqueTag}&q=${encodeURIComponent(`Taxonomy fantasy ${stamp}`)}`);
    expect(stale.body.data).toEqual([]);
  });

  test('metadata and TOC payloads include genres and tags', async () => {
    const metadata = await request(app).get(`/api/v1/contents/${mysteryContent.id}`);
    expect(metadata.status).toBe(200);
    expect(genreSlugs(metadata.body.data)).toEqual(['mystery']);
    expect(tagSlugs(metadata.body.data)).toContain('shared-tag');

    const toc = await request(app).get(`/api/v1/contents/${mysteryContent.id}/read`);
    expect(toc.status).toBe(200);
    expect(genreSlugs(toc.body.data.content)).toEqual(['mystery']);
  });
});

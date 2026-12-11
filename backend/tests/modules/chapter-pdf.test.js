const crypto = require('crypto');
const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { makeTwoPagePdf } = require('../helpers/pdf');
const storage = require('../../src/services/storage');
const { Content, Chapter, ChapterPage } = require('../../src/db/models');

describeDb('Chapter PDF uploads (converted to page images)', () => {
  let creator;
  let novel;
  const storageKeys = [];
  const stamp = `${Date.now()}`;

  const uploadPdf = async (buffer) => {
    const key = `pdf/${creator.id}/${crypto.randomUUID()}.pdf`;
    await storage.putObjectBuffer(key, buffer, 'application/pdf');
    storageKeys.push(key);
    return key;
  };

  const chapterRows = async (chapterNumber) => {
    const chapter = await Chapter.findOne({ where: { contentId: novel.id, chapterNumber } });
    if (!chapter) return { chapter: null, pages: [] };
    const pages = await ChapterPage.findAll({ where: { chapterId: chapter.id }, order: [['pageNumber', 'ASC']] });
    pages.forEach((page) => storageKeys.push(page.mediaUrl));
    return { chapter, pages };
  };

  beforeAll(async () => {
    creator = await makeUser('creator');
    const created = await request(app)
      .post('/api/v1/contents')
      .set('Authorization', bearer(creator))
      .send({ title: `PDF chapters ${stamp}`, contentType: 'novel', status: 'published' });
    expect(created.status).toBe(201);
    novel = created.body.data;
  });

  afterAll(async () => {
    if (novel) {
      const { pages } = await chapterRows(1).catch(() => ({ pages: [] }));
      pages.forEach((page) => storageKeys.push(page.mediaUrl));
      await Chapter.destroy({ where: { contentId: novel.id } });
      await Content.destroy({ where: { id: novel.id } });
    }
    await Promise.all([...new Set(storageKeys)].map((key) => storage.remove(key).catch(() => {})));
    await cleanupUsers([creator]);
    await sequelize.close();
  });

  test('creates a novel chapter from a PDF and stores generated page images', async () => {
    const pdfKey = await uploadPdf(makeTwoPagePdf());

    const created = await request(app)
      .post(`/api/v1/contents/${novel.id}/chapters`)
      .set('Authorization', bearer(creator))
      .send({ chapterNumber: 1, title: 'From PDF', pdfKey });
    expect(created.status).toBe(201);

    const { chapter, pages } = await chapterRows(1);
    expect(chapter.contentBody).toBeNull();
    expect(pages).toHaveLength(2);
    pages.forEach((page, index) => {
      expect(page.pageNumber).toBe(index + 1);
      expect(page.mediaUrl).toMatch(new RegExp(`^page/${creator.id}/.+-p${index + 1}\\.webp$`));
      expect(page.width).toBeGreaterThan(0);
      expect(page.height).toBeGreaterThan(0);
    });

    // The source PDF is consumed by the conversion.
    expect(await storage.exists(pdfKey)).toBe(false);
    expect(await storage.exists(pages[0].mediaUrl)).toBe(true);

    const read = await request(app).get(`/api/v1/contents/${novel.id}/chapters/1`);
    expect(read.status).toBe(200);
    expect(read.body.data.contentBody).toBeNull();
    expect(read.body.data.pages).toHaveLength(2);
    expect(read.body.data.pages[0].mediaUrl).toContain('.webp');
  });

  test('rejects a non-PDF upload and removes the source object', async () => {
    const pdfKey = await uploadPdf(Buffer.from('this is not a pdf'));

    const created = await request(app)
      .post(`/api/v1/contents/${novel.id}/chapters`)
      .set('Authorization', bearer(creator))
      .send({ chapterNumber: 2, title: 'Bad PDF', pdfKey });
    expect(created.status).toBe(422);
    expect(created.body.error.code).toBe('PDF_INVALID');

    const { chapter } = await chapterRows(2);
    expect(chapter).toBeNull();
    expect(await storage.exists(pdfKey)).toBe(false);
  });

  test('rejects mixing a PDF with image pages', async () => {
    const pdfKey = await uploadPdf(makeTwoPagePdf());

    const created = await request(app)
      .post(`/api/v1/contents/${novel.id}/chapters`)
      .set('Authorization', bearer(creator))
      .send({
        chapterNumber: 3,
        pdfKey,
        pages: [{ key: `page/${creator.id}/x.webp`, width: 10, height: 10 }],
      });
    expect(created.status).toBe(400);
  });

  test('updating a chapter with a PDF replaces its pages', async () => {
    const text = await request(app)
      .post(`/api/v1/contents/${novel.id}/chapters`)
      .set('Authorization', bearer(creator))
      .send({ chapterNumber: 4, title: 'Text first', contentBody: 'Old text' });
    expect(text.status).toBe(201);

    const pdfKey = await uploadPdf(makeTwoPagePdf());
    const updated = await request(app)
      .patch(`/api/v1/contents/${novel.id}/chapters/4`)
      .set('Authorization', bearer(creator))
      .send({ pdfKey });
    expect(updated.status).toBe(200);

    const { chapter, pages } = await chapterRows(4);
    expect(chapter.contentBody).toBeNull();
    expect(pages).toHaveLength(2);
    expect(pages[0].mediaUrl).toMatch(new RegExp(`^page/${creator.id}/`));
    expect(await storage.exists(pdfKey)).toBe(false);
  });
});

const { Op } = require('sequelize');
const request = require('supertest');

jest.mock('../../src/services/translate', () => ({
  translate: jest.fn(),
  TARGETS: { en: 'EN-US', zh: 'ZH', ja: 'JA', id: 'ID' },
}));

jest.mock('../../src/modules/roles/roles.service', () => {
  const actual = jest.requireActual('../../src/modules/roles/roles.service');
  return {
    ...actual,
    loadActor: jest.fn(async (id) => ({
      id,
      role: 'user',
      roles: ['user'],
      grants: [],
      isAdmin: false,
      accountStatus: 'active',
    })),
  };
});

const app = require('../../src/app');
const { FeedPost, Follow, AdPost, SubscriptionTier } = require('../../src/db/models');
const feedSchema = require('../../src/modules/feed/feed.schema');
const postsSchema = require('../../src/modules/posts/posts.schema');
const feedService = require('../../src/modules/feed/feed.service');
const postsService = require('../../src/modules/posts/posts.service');
const serializer = require('../../src/modules/posts/post.serializer');
const uploads = require('../../src/modules/uploads/uploads.service');
const storage = require('../../src/services/storage');
const translation = require('../../src/services/translate');
const usersSerializer = require('../../src/modules/users/users.serializer');
const engagement = require('../../src/modules/engagement/engagement.service');
const access = require('../../src/modules/access/access.service');
const { signAccessToken } = require('../../src/middleware/auth');

const page = { limit: 20, page: 1, offset: 0, order: [['createdAt', 'DESC']] };
const token = `Bearer ${signAccessToken({ id: 5, role: 'user' })}`;

afterEach(() => jest.restoreAllMocks());

test('query schemas normalize following and q and reject unsupported translation targets', () => {
  expect(feedSchema.list.parse({ query: { following: '1' } }).query.following).toBe(true);
  expect(feedSchema.list.parse({ query: { following: 'true' } }).query.following).toBe(true);
  expect(feedSchema.list.parse({ query: { following: '0' } }).query.following).toBe(false);
  expect(feedSchema.list.parse({ query: { following: 'false' } }).query.following).toBe(false);
  expect(feedSchema.list.parse({ query: {} }).query.following).toBe(false);
  expect(postsSchema.list.parse({ query: { q: '  hello  ' } }).query.q).toBe('hello');
  expect(postsSchema.translate.parse({ params: { id: '1' }, body: { target: 'ja' } }).body.target).toBe('ja');
  expect(() => postsSchema.translate.parse({ params: { id: '1' }, body: { target: 'ms' } })).toThrow();
});

test('following feed requires an authenticated user', async () => {
  await expect(feedService.build(null, page, undefined, null, true)).rejects.toMatchObject({ status: 401 });
});

test('following feed filters posts by followed author ids', async () => {
  jest.spyOn(AdPost, 'findAll').mockResolvedValue([]);
  const follows = jest.spyOn(Follow, 'findAll').mockResolvedValue([{ followingId: 7 }, { followingId: 9 }]);
  const count = jest.spyOn(FeedPost, 'count').mockResolvedValue(2);
  const findAll = jest.spyOn(FeedPost, 'findAll').mockResolvedValue([]);
  jest.spyOn(serializer, 'serializePosts').mockResolvedValue([]);

  const result = await feedService.build(5, page, undefined, null, true);

  expect(follows).toHaveBeenCalledWith(expect.objectContaining({ where: { followerId: 5 } }));
  expect(count.mock.calls[0][0].where.authorId).toEqual([7, 9]);
  expect(findAll.mock.calls[0][0].where.authorId).toEqual([7, 9]);
  expect(count.mock.calls[0][0].where[Op.or]).toBeDefined();
  expect(result.meta).toMatchObject({ page: 1, limit: 20 });
});

test('following feed with no follows has no posts but keeps ads and meta', async () => {
  const ad = { id: 11, frequency: 1, toJSON: () => ({ id: 11, adTitle: 'Ad' }) };
  jest.spyOn(AdPost, 'findAll').mockResolvedValue([ad]);
  jest.spyOn(Follow, 'findAll').mockResolvedValue([]);
  const count = jest.spyOn(FeedPost, 'count').mockResolvedValue(0);
  jest.spyOn(FeedPost, 'findAll').mockResolvedValue([]);
  jest.spyOn(serializer, 'serializePosts').mockResolvedValue([]);

  const result = await feedService.build(5, page, undefined, null, true);

  expect(count.mock.calls[0][0].where.authorId).toEqual([]);
  expect(result.items.filter((entry) => entry.type === 'post')).toHaveLength(0);
  expect(result.items.some((entry) => entry.type === 'ad')).toBe(true);
  expect(result.meta).toMatchObject({ page: 1, limit: 20, total: 1, hasMore: false });
});

test('feed ads include active ads with open-ended date windows', async () => {
  const findAll = jest.spyOn(AdPost, 'findAll').mockResolvedValue([]);
  jest.spyOn(Follow, 'findAll').mockResolvedValue([]);
  jest.spyOn(FeedPost, 'count').mockResolvedValue(0);
  jest.spyOn(FeedPost, 'findAll').mockResolvedValue([]);
  jest.spyOn(serializer, 'serializePosts').mockResolvedValue([]);

  await feedService.build(5, page, undefined, null, true);

  const where = findAll.mock.calls[0][0].where;
  expect(where.status).toBe('active');
  expect(where[Op.and][0][Op.or]).toEqual(expect.arrayContaining([{ startDate: null }]));
  expect(where[Op.and][1][Op.or]).toEqual(expect.arrayContaining([{ endDate: null }]));
});

test('post list q filter uses an escaped LIKE and keeps visibility filters', async () => {
  const findAndCount = jest.spyOn(FeedPost, 'findAndCountAll').mockResolvedValue({ rows: [], count: 0 });
  jest.spyOn(serializer, 'serializePosts').mockResolvedValue([]);

  await postsService.list({ q: '50%_off' }, page);

  const where = findAndCount.mock.calls[0][0].where;
  expect(where.postContent[Op.like]).toBe('%50\\%\\_off%');
  expect(where[Op.or]).toBeDefined();
});

test('mediaKey wins and is validated as an owned post upload', async () => {
  const assertKey = jest.spyOn(uploads, 'assertOwnedKey').mockResolvedValue('post/5/abc.png');

  await expect(postsService.resolveMediaUrl(
    { mediaKey: 'post/5/abc.png', mediaUrl: 'https://example.test/old.png' },
    { id: 5 },
  )).resolves.toBe('post/5/abc.png');
  expect(assertKey).toHaveBeenCalledWith({ id: 5 }, 'post/5/abc.png', 'post');

  await expect(postsService.resolveMediaUrl(
    { mediaUrl: 'https://example.test/old.png' },
    { id: 5 },
  )).resolves.toBe('https://example.test/old.png');
});

test('upload ownership rejects keys outside the caller folder', async () => {
  jest.spyOn(storage, 'exists').mockResolvedValue(true);

  await expect(uploads.assertOwnedKey({ id: 5 }, 'post/6/x.png', 'post')).rejects.toThrow('Invalid upload key');
  await expect(uploads.assertOwnedKey({ id: 5 }, 'post/5/x.png', 'post')).resolves.toBe('post/5/x.png');
});

test('serializer resolves stored media keys to URLs for unlocked posts', async () => {
  const row = {
    id: 1,
    authorId: 2,
    requiredTierId: null,
    get: (key) => (key === 'contentTierId' || key === 'teaserExcerpt' ? null : undefined),
    toJSON: () => ({ id: 1, authorId: 2, mediaUrl: 'post/2/key.png', postContent: 'body' }),
  };
  const full = {
    id: 1,
    get: (key) => (key === 'mediaUrl' ? 'post/2/key.png' : undefined),
    toJSON: () => ({ id: 1, authorId: 2, mediaUrl: 'post/2/key.png', postContent: 'body' }),
  };
  jest.spyOn(usersSerializer, 'authorMap').mockResolvedValue(new Map());
  jest.spyOn(SubscriptionTier, 'findAll').mockResolvedValue([]);
  jest.spyOn(FeedPost, 'findAll').mockResolvedValue([full]);
  jest.spyOn(storage, 'urlFor').mockResolvedValue('https://cdn.test/post/2/key.png');
  jest.spyOn(engagement, 'countsFor').mockResolvedValue(new Map());
  jest.spyOn(engagement, 'likedByMe').mockResolvedValue(new Map());
  jest.spyOn(engagement, 'followingAuthors').mockResolvedValue(new Map());
  jest.spyOn(access, 'resolveTierAccess').mockResolvedValue({ access: new Map(), maxTierPrice: 0 });

  const [result] = await serializer.serializePosts([row], {});

  expect(result.locked).toBe(false);
  expect(result.mediaUrl).toBe('https://cdn.test/post/2/key.png');
});

test('storage urlFor passes full http(s) URLs through unchanged', async () => {
  await expect(storage.urlFor('https://example.test/image.png')).resolves.toBe('https://example.test/image.png');
});

describe('POST /api/v1/posts/:id/translate', () => {
  beforeEach(() => translation.translate.mockReset());

  test('requires authentication', async () => {
    const r = await request(app).post('/api/v1/posts/1/translate').send({ target: 'en' });
    expect(r.status).toBe(401);
  });

  test('rejects unsupported target ms', async () => {
    const r = await request(app).post('/api/v1/posts/1/translate').set('Authorization', token).send({ target: 'ms' });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('VALIDATION');
    expect(translation.translate).not.toHaveBeenCalled();
  });

  test('translates a visible post and sanitizes translated output', async () => {
    jest.spyOn(FeedPost, 'findOne').mockResolvedValue({ id: 1 });
    jest.spyOn(serializer, 'serializePost').mockResolvedValue({ locked: false, postContent: '<b>你好</b>' });
    translation.translate.mockResolvedValue({
      text: '<i>Hello</i><script>alert(1)</script>',
      target: 'en',
      detectedSource: 'ZH',
      provider: 'deepl',
      cached: false,
    });

    const r = await request(app).post('/api/v1/posts/1/translate').set('Authorization', token).send({ target: 'en' });

    expect(r.status).toBe(200);
    expect(r.body.data).toEqual({
      text: 'Hello', target: 'en', detectedSource: 'ZH', provider: 'deepl', cached: false,
    });
    expect(translation.translate).toHaveBeenCalledWith('<b>你好</b>', 'en');
  });

  test('rejects locked posts', async () => {
    jest.spyOn(FeedPost, 'findOne').mockResolvedValue({ id: 1 });
    jest.spyOn(serializer, 'serializePost').mockResolvedValue({ locked: true, access: { reason: 'SUBSCRIPTION_REQUIRED' } });

    const r = await request(app).post('/api/v1/posts/1/translate').set('Authorization', token).send({ target: 'en' });

    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('CONTENT_LOCKED');
    expect(translation.translate).not.toHaveBeenCalled();
  });
});

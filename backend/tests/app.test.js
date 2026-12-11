const request = require('supertest');
const app = require('../src/app');
const { signAccessToken } = require('../src/middleware/auth');

const token = signAccessToken({ id: 1, role: 'user' });

test('health', async () => {
  const r = await request(app).get('/health');
  expect(r.status).toBe(200);
  expect(r.headers['server-timing']).toMatch(/app;dur=/);
});

test('security headers do not force insecure-request upgrades', async () => {
  const r = await request(app).get('/health');
  // Plain-HTTP deployments (local demo, EC2 :80) must not be rewritten to
  // https:// by the CSP, or same-origin uploads die before reaching nginx.
  expect(r.headers['content-security-policy'] || '').not.toContain('upgrade-insecure-requests');
});

test('unknown route -> 404 json', async () => {
  const r = await request(app).get('/api/v1/nope');
  expect(r.status).toBe(404);
  expect(r.body.error.code).toBe('NOT_FOUND');
});

test('presign requires auth', async () => {
  const r = await request(app).post('/api/v1/uploads/presign').send({});
  expect(r.status).toBe(401);
});

test('presign validates body', async () => {
  const r = await request(app).post('/api/v1/uploads/presign').set('Authorization', `Bearer ${token}`)
    .send({ kind: 'artwork', contentType: 'application/pdf', size: 10 });
  expect(r.status).toBe(400);
  expect(r.body.error.code).toBe('VALIDATION');
});

test('presign accepts PDF uploads only with the pdf kind', async () => {
  const r = await request(app).post('/api/v1/uploads/presign').set('Authorization', `Bearer ${token}`)
    .send({ kind: 'pdf', contentType: 'application/pdf', size: 2048 });
  expect(r.status).toBe(201);
  expect(r.body.data.key).toMatch(/^pdf\/1\/.+\.pdf$/);

  const wrongType = await request(app).post('/api/v1/uploads/presign').set('Authorization', `Bearer ${token}`)
    .send({ kind: 'pdf', contentType: 'image/png', size: 2048 });
  expect(wrongType.status).toBe(400);
}, 20_000);

test('presign returns a key under the caller folder', async () => {
  const r = await request(app).post('/api/v1/uploads/presign').set('Authorization', `Bearer ${token}`)
    .send({ kind: 'artwork', contentType: 'image/png', size: 1000 });
  expect(r.status).toBe(201);
  expect(r.body.data.key).toMatch(/^artwork\/1\/.+\.png$/);
}, 20_000);

test('presign signs upload URLs for the browser origin in local storage mode', async () => {
  // Page opened at http://localhost:3000 while S3_PUBLIC_ENDPOINT points at
  // another host (e.g. a Tailscale IP): the PUT must be signed for, and sent
  // to, the page origin so it stays same-origin through the proxy.
  const r = await request(app).post('/api/v1/uploads/presign').set('Authorization', `Bearer ${token}`)
    .set('Origin', 'http://localhost:3000')
    .send({ kind: 'cover', contentType: 'image/jpeg', size: 1000 });
  expect(r.status).toBe(201);
  expect(r.body.data.uploadUrl).toMatch(/^http:\/\/localhost:3000\/[^/]+\/cover\/1\/.+\.jpg\?/);
}, 20_000);

test('openapi lists registered routes', async () => {
  const r = await request(app).get('/api/v1/docs.json');
  expect(r.body.paths['/uploads/presign'].post).toBeDefined();
});

test('purchase quote is public and documented as public', async () => {
  const q = await request(app).get('/api/v1/purchases/quote?amount=10&currency=MYR');
  expect(q.status).toBe(200);
  expect(q.body.data.currency).toBe('MYR');
  const docs = await request(app).get('/api/v1/docs.json');
  expect(docs.body.paths['/purchases/quote'].get.security).toBeUndefined();
});

// ---- auth + users: validation and access control run before any database call ----
test('register validates body', async () => {
  const r = await request(app).post('/api/v1/auth/register').send({ username: 'x', email: 'nope', password: 'short' });
  expect(r.status).toBe(400);
  expect(r.body.error.code).toBe('VALIDATION');
});

test('register rejects reserved usernames', async () => {
  const r = await request(app).post('/api/v1/auth/register').send({ username: 'admin', email: 'a@b.co', password: 'longenough1' });
  expect(r.status).toBe(400);
});

test('login validates body', async () => {
  const r = await request(app).post('/api/v1/auth/login').send({});
  expect(r.status).toBe(400);
});

test('refresh without cookie is 401', async () => {
  const r = await request(app).post('/api/v1/auth/refresh');
  expect(r.status).toBe(401);
});

test('users/me requires a token', async () => {
  expect((await request(app).get('/api/v1/users/me')).status).toBe(401);
  expect((await request(app).delete('/api/v1/users/me').send({ password: 'x' })).status).toBe(401);
});

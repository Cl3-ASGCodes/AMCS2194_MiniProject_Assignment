jest.mock('../../src/db/reset', () => ({
  resetDatabase: jest.fn(),
  assertResetAllowed: jest.fn(),
  splitSqlStatements: jest.fn(),
}));

const request = require('supertest');
const app = require('../../src/app');
const dbReset = require('../../src/db/reset');
const { signAccessToken } = require('../../src/middleware/auth');

const adminToken = `Bearer ${signAccessToken({ id: 1, role: 'admin' })}`;
const userToken = `Bearer ${signAccessToken({ id: 2, role: 'user' })}`;

beforeEach(() => {
  dbReset.resetDatabase.mockReset();
});

test('database reset requires admin', async () => {
  const res = await request(app).post('/api/v1/dev/db/reset')
    .set('Authorization', userToken)
    .send({ confirm: true, confirmDbName: 'acg_platform' });
  expect(res.status).toBe(403);
  expect(dbReset.resetDatabase).not.toHaveBeenCalled();
});

test('database reset requires literal confirmation', async () => {
  const res = await request(app).post('/api/v1/dev/db/reset')
    .set('Authorization', adminToken)
    .send({ confirm: 'true', confirmDbName: 'acg_platform' });
  expect(res.status).toBe(400);
  expect(res.body.error.code).toBe('VALIDATION');
  expect(dbReset.resetDatabase).not.toHaveBeenCalled();
});

test('database reset passes confirmation to the shared service', async () => {
  dbReset.resetDatabase.mockResolvedValue({ database: 'acg_platform', counts: { users: 2000 } });
  const res = await request(app).post('/api/v1/dev/db/reset')
    .set('Authorization', adminToken)
    .send({ confirm: true, confirmDbName: 'acg_platform' });
  expect(res.status).toBe(200);
  expect(res.body.data.database).toBe('acg_platform');
  expect(dbReset.resetDatabase).toHaveBeenCalledWith({
    confirmDbName: 'acg_platform',
    logger: expect.any(Object),
  });
});

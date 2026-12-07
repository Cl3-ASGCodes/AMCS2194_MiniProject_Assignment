jest.mock('mysql2/promise', () => ({
  createConnection: jest.fn(),
}));

const mysql = require('mysql2/promise');
const { recreateDatabase } = require('../../src/db/reset');

beforeEach(() => {
  jest.clearAllMocks();
});

test('maps maintenance connection access denial to DB_RESET_PRIVILEGES', async () => {
  const denied = Object.assign(new Error('Access denied'), { code: 'ER_DBACCESS_DENIED_ERROR' });
  mysql.createConnection.mockRejectedValueOnce(denied);

  await expect(recreateDatabase()).rejects.toMatchObject({
    status: 503,
    code: 'DB_RESET_PRIVILEGES',
  });
});

test('maps maintenance query access denial to DB_RESET_PRIVILEGES', async () => {
  const denied = Object.assign(new Error('Access denied'), { code: 'ER_DBACCESS_DENIED_ERROR' });
  const end = jest.fn().mockResolvedValue(undefined);
  mysql.createConnection.mockResolvedValueOnce({
    query: jest.fn().mockRejectedValueOnce(denied),
    end,
  });

  await expect(recreateDatabase()).rejects.toMatchObject({
    status: 503,
    code: 'DB_RESET_PRIVILEGES',
  });
  expect(end).toHaveBeenCalled();
});

test('drops every table in the target schema', async () => {
  const end = jest.fn().mockResolvedValue(undefined);
  const query = jest.fn()
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce([[{ name: 'users' }, { name: '`odd`' }]])
    .mockResolvedValue(undefined);
  mysql.createConnection.mockResolvedValueOnce({ query, end });

  await recreateDatabase();

  expect(query).toHaveBeenCalledWith('SET FOREIGN_KEY_CHECKS = 0');
  expect(query).toHaveBeenCalledWith(
    'SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?',
    [expect.any(String)],
  );
  expect(query).toHaveBeenCalledWith('DROP TABLE IF EXISTS `users`');
  expect(query).toHaveBeenCalledWith('DROP TABLE IF EXISTS ```odd```');
  expect(end).toHaveBeenCalled();
});

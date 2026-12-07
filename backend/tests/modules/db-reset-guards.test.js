const { assertResetAllowed, splitSqlStatements } = require('../../src/db/reset');

const config = {
  NODE_ENV: 'development',
  ALLOW_DB_WIPE: 'true',
  DB_NAME: 'acg_platform',
};

test('allows a matching dev confirmation', () => {
  expect(() => assertResetAllowed({ confirmDbName: 'acg_platform', config })).not.toThrow();
});

test('rejects production resets', () => {
  try {
    assertResetAllowed({ confirmDbName: 'acg_platform', config: { ...config, NODE_ENV: 'production' } });
    throw new Error('expected rejection');
  } catch (err) {
    expect(err.code).toBe('DB_RESET_PRODUCTION');
  }
});

test('rejects disabled resets', () => {
  try {
    assertResetAllowed({ confirmDbName: 'acg_platform', config: { ...config, ALLOW_DB_WIPE: 'false' } });
    throw new Error('expected rejection');
  } catch (err) {
    expect(err.code).toBe('DB_RESET_DISABLED');
  }
});

test('rejects mismatched confirmation', () => {
  try {
    assertResetAllowed({ confirmDbName: 'other_db', config });
    throw new Error('expected rejection');
  } catch (err) {
    expect(err.code).toBe('DB_RESET_CONFIRMATION');
  }
});

test('rejects system schema names', () => {
  try {
    assertResetAllowed({ confirmDbName: 'mysql', config: { ...config, DB_NAME: 'mysql' } });
    throw new Error('expected rejection');
  } catch (err) {
    expect(err.code).toBe('DB_RESET_INVALID_NAME');
  }
});

test('splits seed SQL into executable statements', () => {
  expect(splitSqlStatements('SET NAMES utf8mb4;\nINSERT INTO users (id) VALUES (1);\n')).toEqual([
    'SET NAMES utf8mb4',
    'INSERT INTO users (id) VALUES (1)',
  ]);
});

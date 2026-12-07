const useDevDb = process.env.ACG_TEST_DB === 'dev';

Object.assign(process.env, {
  NODE_ENV: 'test',
  ...(!useDevDb && {
    DB_NAME: 'test', DB_USER: 'test', DB_PASSWORD: 'test', DB_HOST: 'localhost',
    REDIS_URL: 'redis://localhost:6379',
    S3_ENDPOINT: 'http://localhost:9000', S3_PUBLIC_ENDPOINT: 'http://localhost:9000',
    S3_BUCKET: 'test', S3_ACCESS_KEY: 'test', S3_SECRET_KEY: 'testtest',
  }),
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || 'test-secret-test-secret',
});

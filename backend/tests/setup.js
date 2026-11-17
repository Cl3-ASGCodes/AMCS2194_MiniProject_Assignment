Object.assign(process.env, {
  NODE_ENV: 'test', DB_NAME: 'test', DB_USER: 'test', DB_PASSWORD: 'test', DB_HOST: 'localhost',
  JWT_ACCESS_SECRET: 'test-secret-test-secret', REDIS_URL: 'redis://localhost:6379',
  S3_ENDPOINT: 'http://localhost:9000', S3_PUBLIC_ENDPOINT: 'http://localhost:9000',
  S3_BUCKET: 'test', S3_ACCESS_KEY: 'test', S3_SECRET_KEY: 'testtest',
});

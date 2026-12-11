const { z } = require('zod');

// Accept common alternative names so an existing .env keeps working.
const alias = (target, ...names) => {
  if (process.env[target]) return;
  const found = names.find((n) => process.env[n]);
  if (found) process.env[target] = process.env[found];
};
alias('JWT_ACCESS_SECRET', 'JWT_SECRET', 'ACCESS_TOKEN_SECRET');
alias('ALLOW_DB_WIPE', 'DB_WIPE_ALLOWED', 'ACG_ALLOW_DB_WIPE');
alias('S3_ACCESS_KEY', 'S3_ACCESS_KEY_ID', 'AWS_ACCESS_KEY_ID', 'RUSTFS_ACCESS_KEY');
alias('S3_SECRET_KEY', 'S3_SECRET_ACCESS_KEY', 'AWS_SECRET_ACCESS_KEY', 'RUSTFS_SECRET_KEY');
alias('S3_SESSION_TOKEN', 'AWS_SESSION_TOKEN');
alias('S3_PUBLIC_ENDPOINT', 'S3_ENDPOINT');
alias('PLATFORM_FEE_PERCENT', 'STRIPE_PLATFORM_FEE_PERCENT');
alias('FIREBASE_SERVICE_ACCOUNT_JSON', 'FCM_SERVICE_ACCOUNT_JSON');

// Align names with .env.example if they differ. Optional integrations are optional on purpose:
// the matching service throws a clear 503 only when it is actually used without being configured.
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  FRONTEND_URL: z.string().default('http://localhost:3000'),
  // Comma-separated browser origins allowed to call the API and Socket.io.
  // Defaults to FRONTEND_URL when unset.
  CORS_ORIGIN: z.string().optional(),

  DB_HOST: z.string().default('mysql'),
  DB_PORT: z.coerce.number().default(3306),
  DB_NAME: z.string(),
  DB_USER: z.string(),
  DB_PASSWORD: z.string(),
  ALLOW_DB_WIPE: z.enum(['true', 'false']).default('false'),

  REDIS_URL: z.string().default('redis://redis:6379'),
  REDIS_PASSWORD: z.string().optional(), // only needed if REDIS_URL has no password in it

  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_ACCESS_TTL: z.string().default('15m'),
  REFRESH_TTL_DAYS: z.coerce.number().default(30),

  S3_ENDPOINT: z.string(),
  S3_PUBLIC_ENDPOINT: z.string().default(''),
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string(),
  MEDIA_BASE_URL: z.string().optional(), // public CDN/bucket base URL; if empty, presigned GET URLs are used
  // Leave both blank on EC2 to use the instance role (LabRole) via IMDS.
  // Set both (plus S3_SESSION_TOKEN for temporary ASIA credentials) for static keys.
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  S3_SESSION_TOKEN: z.string().optional(),

  SMTP_HOST: z.string().default('mailpit'),
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().default('ACG Platform <no-reply@acg.local>'),

  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  PLATFORM_FEE_PERCENT: z.coerce.number().default(6),

  DEEPL_API_KEY: z.string().optional(),
  FX_API_URL: z.string().default('https://open.er-api.com/v6/latest/USD'),
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().optional(),
  MODERATION_BLOCKLIST: z.string().optional(), // comma-separated terms for the local text filter
  IMAGE_MODERATION_PROVIDER: z.enum(['none', 'mock', 'external']).default('none'),
  IMAGE_MODERATION_ENDPOINT: z.string().optional(),
  IMAGE_MODERATION_API_KEY: z.string().optional(),
  AGE_GATE_DEFAULT_MIN_AGE: z.coerce.number().int().min(0).default(13),
  RETENTION_DEFAULT_DAYS: z.coerce.number().int().min(1).optional(),
  RATE_LIMIT_REDIS: z.string().default('true'),
  STRIPE_ENABLED: z.string().default('false'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}
module.exports = parsed.data;

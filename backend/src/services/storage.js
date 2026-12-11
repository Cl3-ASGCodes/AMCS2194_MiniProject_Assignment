const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const env = require('../config/env');

// Static keys are optional: on EC2 leave both blank and the SDK falls back to the
// instance role (LabRole) via IMDS. Temporary ASIA credentials also need a session token.
const staticCredentials = env.S3_ACCESS_KEY && env.S3_SECRET_KEY
  ? {
      accessKeyId: env.S3_ACCESS_KEY,
      secretAccessKey: env.S3_SECRET_KEY,
      ...(env.S3_SESSION_TOKEN ? { sessionToken: env.S3_SESSION_TOKEN } : {}),
    }
  : undefined;

const base = {
  region: env.S3_REGION,
  // Path-style is required for RustFS/MinIO. AWS S3 uses virtual-hosted style.
  forcePathStyle: Boolean(env.S3_ENDPOINT) && !/amazonaws\.com/i.test(env.S3_ENDPOINT),
  ...(staticCredentials ? { credentials: staticCredentials } : {}),
};
// Backend talks to the internal endpoint; presigned URLs must be signed for the browser-facing one.
const internal = new S3Client({ ...base, endpoint: env.S3_ENDPOINT });
const publicClient = new S3Client({ ...base, endpoint: env.S3_PUBLIC_ENDPOINT });
const Bucket = env.S3_BUCKET;

const presignPut = (key, contentType, expiresIn = 300) =>
  getSignedUrl(publicClient, new PutObjectCommand({ Bucket, Key: key, ContentType: contentType }), { expiresIn });
const presignGet = (key, expiresIn = 3600) =>
  getSignedUrl(publicClient, new GetObjectCommand({ Bucket, Key: key }), { expiresIn });

// Database columns named media_url / avatar_url / cover_image hold storage KEYS. Turn one into a URL at read time:
// a public base URL (CDN) when MEDIA_BASE_URL is set, otherwise a 1-hour presigned link.
const urlFor = async (key) => {
  if (!key) return null;
  if (/^https?:\/\//.test(key)) return key; // already a full URL
  return env.MEDIA_BASE_URL ? `${env.MEDIA_BASE_URL.replace(/\/$/, '')}/${key}` : presignGet(key, 3600);
};

const exists = async (key) => {
  try { await internal.send(new HeadObjectCommand({ Bucket, Key: key })); return true; } catch (_) { return false; }
};
const remove = (key) => internal.send(new DeleteObjectCommand({ Bucket, Key: key }));
const getObjectBuffer = async (key) => {
  try {
    const res = await internal.send(new GetObjectCommand({ Bucket, Key: key }));
    const chunks = [];
    for await (const chunk of res.Body) chunks.push(Buffer.from(chunk));
    return { buffer: Buffer.concat(chunks), contentType: res.ContentType || 'application/octet-stream' };
  } catch (_) {
    return null;
  }
};

module.exports = { presignPut, presignGet, urlFor, exists, remove, getObjectBuffer };

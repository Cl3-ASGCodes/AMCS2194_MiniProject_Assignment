const env = require('../config/env');
const logger = require('../utils/logger');
const storage = require('./storage');

const PROVIDER = String(env.IMAGE_MODERATION_PROVIDER || 'none').toLowerCase();

const normalize = (allowed, labels = [], provider = PROVIDER) => ({ allowed: !!allowed, labels, provider });

const scanWithExternal = async (buffer, contentType) => {
  if (!env.IMAGE_MODERATION_ENDPOINT) return normalize(true, [], 'external-unconfigured');
  const res = await fetch(env.IMAGE_MODERATION_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(env.IMAGE_MODERATION_API_KEY ? { Authorization: `Bearer ${env.IMAGE_MODERATION_API_KEY}` } : {}),
    },
    body: JSON.stringify({ contentType, imageBase64: buffer.toString('base64') }),
  });
  if (!res.ok) throw new Error(`Image moderation provider returned ${res.status}`);
  const body = await res.json().catch(() => ({}));
  const labels = Array.isArray(body.labels) ? body.labels.map(String) : [];
  const blocked = body.allowed === false || labels.some((label) => String(label).toLowerCase().includes('block'));
  return normalize(!blocked, labels, 'external');
};

const scanBuffer = async (buffer, contentType = 'application/octet-stream') => {
  if (!buffer || PROVIDER === 'none') return normalize(true, [], PROVIDER || 'none');
  if (PROVIDER === 'mock') {
    const blocked = buffer.includes(Buffer.from('ACG_BLOCK_IMAGE'));
    return normalize(!blocked, blocked ? ['mock-blocked'] : [], 'mock');
  }
  if (PROVIDER === 'external') return scanWithExternal(buffer, contentType);
  logger.warn('Unknown IMAGE_MODERATION_PROVIDER, allowing upload', { provider: PROVIDER });
  return normalize(true, [], PROVIDER);
};

const scanKey = async (key) => {
  if (PROVIDER === 'none') return normalize(true, [], 'none');
  const data = await storage.getObjectBuffer(key);
  if (!data) return normalize(true, [], PROVIDER);
  return scanBuffer(data.buffer, data.contentType);
};

module.exports = { scanBuffer, scanKey };

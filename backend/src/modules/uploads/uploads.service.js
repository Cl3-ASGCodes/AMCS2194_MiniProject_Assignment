const crypto = require('crypto');
const storage = require('../../services/storage');
const imageModeration = require('../../services/imageModeration');
const AppError = require('../../utils/AppError');

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

// Returns a key the client uploads to directly; modules store the key, never the file.
exports.createPresign = async (user, { kind, contentType }) => {
  const key = `${kind}/${user.id}/${crypto.randomUUID()}.${EXT[contentType]}`;
  const uploadUrl = await storage.presignPut(key, contentType, 300);
  return { key, uploadUrl, method: 'PUT', headers: { 'Content-Type': contentType }, expiresIn: 300 };
};

// Call from artwork/reader/users BEFORE saving a key the client sent:
// the key must live under the caller's own folder for that kind, and the object must really exist.
exports.assertOwnedKey = async (user, key, kind) => {
  const prefix = `${kind}/${user.id}/`;
  if (typeof key !== 'string' || !key.startsWith(prefix) || key.includes('..') || key.length > 300) {
    throw AppError.badRequest('Invalid upload key');
  }
  if (!(await storage.exists(key))) throw AppError.badRequest('File was not uploaded');
  const scan = await imageModeration.scanKey(key);
  if (!scan.allowed) {
    await storage.remove(key).catch(() => {});
    throw new AppError(422, 'IMAGE_MODERATION_BLOCKED', 'Image failed moderation checks', { labels: scan.labels, provider: scan.provider });
  }
  return key;
};

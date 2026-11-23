const storage = require('../../services/storage');
const { User } = require('../../db/models');
const { loadActor } = require('../roles/roles.service');

const toAuthor = async (u) => ({
  id: u.id,
  username: u.username,
  displayName: u.displayName,
  avatarUrl: await storage.urlFor(u.avatarUrl),
});

exports.author = async (input) => (Array.isArray(input) ? Promise.all(input.map(toAuthor)) : toAuthor(input));

exports.loadAuthors = async (ids) => {
  const unique = [...new Set((ids || []).filter((id) => id != null).map(String))];
  if (!unique.length) return new Map();
  const rows = await User.findAll({ where: { id: unique }, attributes: ['id', 'username', 'displayName', 'avatarUrl'] });
  return new Map(rows.map((row) => [String(row.id), row]));
};

exports.authorMap = async (rows) => {
  const ids = (rows || []).map((row) => row.authorId ?? row.userId ?? row.creatorId ?? row.id);
  const loaded = await exports.loadAuthors(ids);
  const result = new Map();
  for (const [key, user] of loaded) result.set(key, await toAuthor(user));
  return result;
};

exports.attachCreators = async (rows) => {
  const plain = (Array.isArray(rows) ? rows : [rows]).filter(Boolean)
    .map((row) => (typeof row.toJSON === 'function' ? row.toJSON() : row));
  const creators = await exports.authorMap(plain);
  return plain.map((row) => ({ ...row, creator: creators.get(String(row.creatorId)) || null }));
};

// What the owner sees about themselves.
exports.own = async (u) => {
  const actor = await loadActor(u.id);
  return {
    id: u.id, username: u.username, email: u.email, displayName: u.displayName, bio: u.bio,
    profileSkin: u.profileSkin, landingPageConfig: u.landingPageConfig, avatarUrl: await storage.urlFor(u.avatarUrl),
    role: u.role, roles: actor?.roles || [u.role], grants: actor?.grants || [], accountStatus: u.accountStatus,
    language: u.language, birthDate: u.birthDate, country: u.country,
    tutorialDismissed: u.tutorialDismissed, createdAt: u.createdAt,
  };
};

// What anyone sees. No email, birth date, country or status.
exports.pub = async (u) => {
  const actor = await loadActor(u.id);
  return {
    id: u.id, username: u.username, displayName: u.displayName, bio: u.bio, profileSkin: u.profileSkin,
    landingPageConfig: u.landingPageConfig, avatarUrl: await storage.urlFor(u.avatarUrl),
    role: u.role, roles: actor?.roles || [u.role], createdAt: u.createdAt,
  };
};

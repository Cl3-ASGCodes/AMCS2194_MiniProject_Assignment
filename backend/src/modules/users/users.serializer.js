const storage = require('../../services/storage');
const { loadActor } = require('../roles/roles.service');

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

// Demo accounts (personas) used by 003/004 seeders and the manual tests.
// Idempotent: safe to re-run. Dev/test databases only (skipped in production
// unless DEMO_SEED=1).
//
// Run:  npm run db:seed
// Password: DEMO_PASSWORD env var, default "Demo1234!" for every account.
//
//   aria_creator   creator    aria.creator@example.com    (harbor-noir comic/novel)
//   kenji_author   creator    kenji.author@example.com    (fantasy manga, JP)
//   jordan_reader  reader     jordan.reader@example.com   (subscriber/follower)
//   mod_taylor     moderator  mod.taylor@example.com      (moderation queue)
//   demo_admin     admin      demo.admin@example.com      (ads/users/dashboard)
const password = require('../../utils/password');

const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'Demo1234!';

const USERS = [
  {
    username: 'aria_creator', email: 'aria.creator@example.com', displayName: 'Aria Vance',
    bio: 'Harbor-noir comic artist and novelist based in Georgetown, Penang. Skyline Harbor updates every Friday — found families, sky trains, and lighthouses that keep secrets.',
    role: 'user', roles: ['creator', 'user'], language: 'en', country: 'MY',
  },
  {
    username: 'kenji_author', email: 'kenji.author@example.com', displayName: 'Kenji Takahashi',
    bio: 'Manga artist from Kyoto. Chronicles of the Starwoven Guild is a weekly fantasy serial about mapwrights, toll roads, and the guild that refuses to let a road be forgotten.',
    role: 'user', roles: ['creator', 'user'], language: 'ja', country: 'JP',
  },
  {
    username: 'jordan_reader', email: 'jordan.reader@example.com', displayName: 'Jordan Lee',
    bio: 'Weekend reader of comics and serialized novels. Subscribes to Aria and Kenji, votes in every poll, and occasionally buys the signed prints.',
    role: 'user', roles: ['user'], language: 'en', country: 'MY',
  },
  {
    username: 'mod_taylor', email: 'mod.taylor@example.com', displayName: 'Taylor (Mod)',
    bio: 'Community moderator. Keeps reports moving, the forum welcoming, and spoilers tagged.',
    role: 'user', roles: ['moderator', 'user'], language: 'en', country: 'MY',
  },
  {
    username: 'demo_admin', email: 'demo.admin@example.com', displayName: 'Demo Admin',
    bio: 'Administrator demo account for moderation oversight, ads, and user management.',
    role: 'admin', roles: ['admin', 'user'], language: 'en', country: 'MY',
  },
];

async function ensureUser(models, spec, passwordHash) {
  const [user] = await models.User.findOrCreate({
    where: { username: spec.username },
    defaults: {
      email: spec.email, passwordHash, displayName: spec.displayName, bio: spec.bio,
      role: spec.role, accountStatus: 'active', language: spec.language, country: spec.country,
    },
  });
  // Keep the demo login working if the row already existed with a stale hash.
  const needsFix = !user.passwordHash || user.accountStatus !== 'active';
  if (needsFix) await user.update({ passwordHash, accountStatus: 'active' });
  return user;
}

async function ensureRole(models, user, roleName, assignedBy) {
  const [role] = await models.Role.findOrCreate({ where: { roleName } });
  const existing = await models.UserRole.findOne({
    where: { userId: user.id, roleId: role.id, revokedAt: null },
  });
  if (!existing) {
    await models.UserRole.create({ userId: user.id, roleId: role.id, assignedBy, assignedAt: new Date() });
  }
  return role;
}

module.exports = async (models) => {
  if (process.env.NODE_ENV === 'production' && process.env.DEMO_SEED !== '1') {
    console.log('skipping demo accounts in production (set DEMO_SEED=1 to force)');
    return;
  }

  const hash = await password.hash(DEMO_PASSWORD);
  const byUsername = {};
  for (const spec of USERS) {
    // eslint-disable-next-line no-await-in-loop
    byUsername[spec.username] = await ensureUser(models, spec, hash);
  }

  for (const spec of USERS) {
    for (const roleName of spec.roles) {
      // eslint-disable-next-line no-await-in-loop
      await ensureRole(models, byUsername[spec.username], roleName, byUsername.demo_admin.id);
    }
  }
};

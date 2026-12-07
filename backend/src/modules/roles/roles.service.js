const { Role, User, UserRole } = require('../../db/models');
const cache = require('../../services/cache');
const AppError = require('../../utils/AppError');

const ROLE_NAMES = ['user', 'creator', 'moderator', 'admin', 'post_moderator', 'forum_moderator', 'forum_owner'];
const JWT_ROLES = ['user', 'admin'];

const loadActor = async (userId) => cache.wrap(`actor:${userId}`, 60, async () => {
  const [user, assignments, roles] = await Promise.all([
    User.findByPk(userId, { attributes: ['id', 'username', 'displayName', 'accountStatus', 'birthDate', 'country', 'role', 'createdAt'] }),
    UserRole.findAll({ where: { userId, revokedAt: null } }),
    Role.findAll(),
  ]);
  if (!user) return null;
  const names = new Map(roles.map((r) => [String(r.id), r.roleName]));
  const grants = assignments.map((a) => ({
    id: a.id,
    role: names.get(String(a.roleId)),
    scopeType: a.scopeType || null,
    scopeId: a.scopeId ? String(a.scopeId) : null,
    assignedAt: a.assignedAt,
    eligibility: a.eligibility || null,
  })).filter((g) => ROLE_NAMES.includes(g.role));

  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    accountStatus: user.accountStatus,
    birthDate: user.birthDate,
    country: user.country,
    role: user.role === 'admin' ? 'admin' : 'user',
    roles: [...new Set(grants.map((g) => g.role))],
    grants,
    isAdmin: grants.some((g) => g.role === 'admin'),
  };
});

const invalidateActor = (userId) => cache.del(`actor:${userId}`, `acct:${userId}`);

const hasRole = (actor, role, scope = null) => {
  if (!actor) return false;
  if (actor.roles?.includes(role)) {
    if (!scope) return true;
    return actor.grants?.some((g) => g.role === role && g.scopeType === scope.scopeType && String(g.scopeId) === String(scope.scopeId));
  }
  return false;
};

const isAdmin = (actor) => !!actor && (actor.isAdmin || actor.roles?.includes('admin') || actor.role === 'admin');

const getRoleId = async (roleName) => {
  if (!ROLE_NAMES.includes(roleName)) throw AppError.badRequest('Unknown role');
  const role = await Role.findOne({ where: { roleName } });
  if (!role) throw new Error(`Role lookup missing: ${roleName}`);
  return role.id;
};

const grantRole = async ({ userId, roleName, scopeType = null, scopeId = null, assignedBy = null, eligibility = null }) => {
  const roleId = await getRoleId(roleName);
  const where = { userId, roleId, scopeType: scopeType || null, scopeId: scopeId || null, revokedAt: null };
  const existing = await UserRole.findOne({ where });
  if (existing) {
    if (eligibility) await existing.update({ eligibility });
    return existing;
  }
  const created = await UserRole.create({ ...where, assignedBy, assignedAt: new Date(), eligibility });
  await invalidateActor(userId);
  return created;
};

const revokeRole = async ({ userId, roleName, scopeType = null, scopeId = null }) => {
  const roleId = await getRoleId(roleName);
  const [count] = await UserRole.update(
    { revokedAt: new Date() },
    { where: { userId, roleId, scopeType: scopeType || null, scopeId: scopeId || null, revokedAt: null } },
  );
  if (count) await invalidateActor(userId);
  return count;
};

const activeGrants = async (roleName, scopeType = null, scopeId = null) => {
  const roleId = await getRoleId(roleName);
  const rows = await UserRole.findAll({
    where: {
      roleId,
      ...(scopeType != null && { scopeType }),
      ...(scopeId != null && { scopeId }),
      revokedAt: null,
      '$User.account_status$': 'active',
    },
    include: [{ model: User, as: 'User', attributes: ['id', 'username', 'displayName', 'accountStatus', 'createdAt'] }],
    order: [['assignedAt', 'ASC'], ['id', 'ASC']],
  });
  return rows.map((row) => ({
    id: row.userId,
    userId: row.userId,
    role: roleName,
    scopeType: row.scopeType,
    scopeId: row.scopeId ? String(row.scopeId) : null,
    assignedAt: row.assignedAt,
    username: row.User?.username,
    displayName: row.User?.displayName,
    accountStatus: row.User?.accountStatus,
  }));
};

const assertNotLastAdmin = async (userId) => {
  const admins = await activeGrants('admin');
  if (!admins.some((a) => String(a.id) === String(userId))) return;
  if (admins.length <= 1) throw new AppError(409, 'LAST_ADMIN_PROTECTED', 'At least one active admin must remain');
};

module.exports = {
  ROLE_NAMES,
  JWT_ROLES,
  loadActor,
  invalidateActor,
  hasRole,
  isAdmin,
  getRoleId,
  grantRole,
  revokeRole,
  activeGrants,
  assertNotLastAdmin,
};

const { ForumCategory, FeedPost, User, UserRole, Role } = require('../../db/models');
const AppError = require('../../utils/AppError');
const audit = require('../../services/audit');
const { notify } = require('../../services/notify');
const roles = require('../roles/roles.service');

const DEFAULT_POST_MODERATOR_ELIGIBILITY = { minAgeDays: 30, minApprovedPosts: 50 };

const effectiveEligibility = (requested = {}) => {
  const input = requested || {};
  return {
    minAgeDays: Math.max(DEFAULT_POST_MODERATOR_ELIGIBILITY.minAgeDays, Number(input.minAgeDays) || 0),
    minApprovedPosts: Math.max(DEFAULT_POST_MODERATOR_ELIGIBILITY.minApprovedPosts, Number(input.minApprovedPosts) || 0),
  };
};

const checkPostModeratorEligibility = async (targetId, requested = {}) => {
  const rules = effectiveEligibility(requested);
  const user = await User.findByPk(targetId);
  if (!user) throw AppError.notFound('User not found');
  const ageDays = Math.floor((Date.now() - new Date(user.createdAt).getTime()) / 86400000);
  const approvedPosts = await FeedPost.count({ where: { authorId: targetId, moderationStatus: 'visible' } });
  const reasons = [];
  if (!['active'].includes(user.accountStatus)) reasons.push('Account must be active');
  if (ageDays < rules.minAgeDays) reasons.push(`Account must be at least ${rules.minAgeDays} days old`);
  if (approvedPosts < rules.minApprovedPosts) reasons.push(`At least ${rules.minApprovedPosts} approved posts are required`);
  return { eligible: reasons.length === 0, reasons, rules, stats: { ageDays, approvedPosts } };
};

const list = async (userId) => {
  const assignments = await UserRole.findAll({
    where: { userId, revokedAt: null },
    include: [{ model: Role, as: 'Role', attributes: ['roleName'] }],
    order: [['assignedAt', 'ASC']],
  });
  return assignments.map((a) => ({
    id: a.id,
    roleName: a.Role?.roleName,
    scopeType: a.scopeType,
    scopeId: a.scopeId ? String(a.scopeId) : null,
    assignedAt: a.assignedAt,
    eligibility: a.eligibility || null,
  }));
};

const validateScope = async (roleName, scopeType, scopeId) => {
  if (!['forum_moderator', 'forum_owner'].includes(roleName)) return;
  if (scopeType !== 'forum_category' || !scopeId) throw AppError.badRequest('Forum roles require a forum scope');
  const forum = await ForumCategory.findByPk(scopeId);
  if (!forum) throw AppError.notFound('Forum not found');
};

const grant = async (targetId, actorId, body, req) => {
  const { roleName, scopeType = null, scopeId = null, eligibility = null } = body;
  await validateScope(roleName, scopeType, scopeId);
  let effective = eligibility;
  if (roleName === 'post_moderator') {
    const check = await checkPostModeratorEligibility(targetId, eligibility);
    if (!check.eligible) throw new AppError(422, 'ELIGIBILITY_FAILED', check.reasons.join('; '));
    effective = check.rules;
  }
  const row = await roles.grantRole({ userId: targetId, roleName, scopeType, scopeId, assignedBy: actorId, eligibility: effective });
  audit.record(req, 'admin.role.grant', 'user', targetId, { roleName, scopeType, scopeId, eligibility: effective });
  await notify(targetId, 'role.granted', { roleName, scopeType, scopeId, actorId });
  return { id: row.id, roleName, scopeType, scopeId: scopeId ? String(scopeId) : null, eligibility: effective };
};

const revoke = async (targetId, actorId, body, req) => {
  const { roleName, scopeType = null, scopeId = null, confirm = false } = body;
  if (roleName === 'admin') await roles.assertNotLastAdmin(targetId);
  await validateScope(roleName, scopeType, scopeId);
  if (roleName === 'forum_owner' && scopeId) {
    const forum = require('../forum/forum.service');
    const result = await forum.applyOwnerExit(scopeId, targetId, actorId, confirm, req);
    audit.record(req, 'admin.role.revoke', 'user', targetId, { roleName, scopeType, scopeId, ...result });
    return result;
  }
  const count = await roles.revokeRole({ userId: targetId, roleName, scopeType, scopeId });
  audit.record(req, 'admin.role.revoke', 'user', targetId, { roleName, scopeType, scopeId, removed: count });
  await notify(targetId, 'role.revoked', { roleName, scopeType, scopeId, actorId });
  return { removed: count };
};

module.exports = {
  DEFAULT_POST_MODERATOR_ELIGIBILITY,
  effectiveEligibility,
  checkPostModeratorEligibility,
  list,
  grant,
  revoke,
};

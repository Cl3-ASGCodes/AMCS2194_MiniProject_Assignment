const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');
const { signAccessToken } = require('../../src/middleware/auth');
const { hasRole, isAdmin, ROLE_NAMES, JWT_ROLES } = require('../../src/modules/roles/roles.service');
const { effectiveEligibility, DEFAULT_POST_MODERATOR_ELIGIBILITY } = require('../../src/modules/admin/roles.service');

test('JWT role claim is restricted to user and admin', () => {
  const admin = jwt.verify(signAccessToken({ id: 1, role: 'admin' }), env.JWT_ACCESS_SECRET);
  const user = jwt.verify(signAccessToken({ id: 2, role: 'moderator' }), env.JWT_ACCESS_SECRET);
  expect(admin.role).toBe('admin');
  expect(user.role).toBe('user');
  expect(JWT_ROLES).toEqual(['user', 'admin']);
});

test('permission helper checks global and scoped roles', () => {
  const actor = {
    role: 'user',
    roles: ['user', 'forum_moderator'],
    grants: [{ role: 'forum_moderator', scopeType: 'forum_category', scopeId: '7' }],
  };
  expect(hasRole(actor, 'forum_moderator')).toBe(true);
  expect(hasRole(actor, 'forum_moderator', { scopeType: 'forum_category', scopeId: 7 })).toBe(true);
  expect(hasRole(actor, 'forum_moderator', { scopeType: 'forum_category', scopeId: 8 })).toBe(false);
  expect(isAdmin(actor)).toBe(false);
  expect(isAdmin({ role: 'admin', roles: ['admin'] })).toBe(true);
  expect(ROLE_NAMES).toContain('post_moderator');
});

test('post moderator eligibility floors cannot be lowered', () => {
  expect(DEFAULT_POST_MODERATOR_ELIGIBILITY).toEqual({ minAgeDays: 30, minApprovedPosts: 50 });
  expect(effectiveEligibility({ minAgeDays: 1, minApprovedPosts: 2 })).toEqual({ minAgeDays: 30, minApprovedPosts: 50 });
  expect(effectiveEligibility({ minAgeDays: 60, minApprovedPosts: 100 })).toEqual({ minAgeDays: 60, minApprovedPosts: 100 });
});

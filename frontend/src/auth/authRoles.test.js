import { hasAnyRole, hasRole, isAdmin, MODERATION_ROLES, normalizeUser } from './AuthContext';

describe('auth role helpers', () => {
  it('preserves roles arrays while keeping the legacy role usable', () => {
    const normalized = normalizeUser({ id: 1, role: 'user', roles: ['creator', 'moderator'] });
    expect(normalized.roles).toEqual(['creator', 'moderator', 'user']);
    expect(hasRole(normalized, 'creator')).toBe(true);
    expect(hasRole(normalized, 'admin')).toBe(false);
  });

  it('recognises admin from roles[] even when the JWT role is user', () => {
    const user = { role: 'user', roles: ['user', 'admin'] };
    expect(isAdmin(user)).toBe(true);
    expect(hasAnyRole(user, ['moderator', 'admin'])).toBe(true);
    expect(isAdmin({ role: 'admin' })).toBe(true);
  });

  it('checks scoped grants when they are available', () => {
    const user = { role: 'user', roles: ['forum_moderator'], grants: [{ role: 'forum_moderator', scopeType: 'forum_category', scopeId: '7' }] };
    expect(hasRole(user, 'forum_moderator', { scopeType: 'forum_category', scopeId: 7 })).toBe(true);
    expect(hasRole(user, 'forum_moderator', { scopeType: 'forum_category', scopeId: 8 })).toBe(false);
  });

  it('requires a matching grant for scoped forum roles', () => {
    const user = { role: 'user', roles: ['forum_moderator'] };
    expect(hasRole(user, 'forum_moderator', { scopeType: 'forum_category', scopeId: 7 })).toBe(false);
    expect(hasRole({ role: 'user', roles: ['moderator'] }, 'moderator', { scopeType: 'forum_category', scopeId: 7 })).toBe(true);
  });

  it('includes scoped forum roles in the moderation allow-list', () => {
    expect(MODERATION_ROLES).toEqual(expect.arrayContaining(['admin', 'moderator', 'post_moderator', 'forum_moderator', 'forum_owner']));
  });

  it('uses the dev role from a token response until the user reloads', () => {
    const user = normalizeUser({ role: 'user', devRole: 'moderator' });
    expect(user.roles).toEqual(['moderator', 'user']);
    expect(hasRole(user, 'moderator')).toBe(true);
  });
});

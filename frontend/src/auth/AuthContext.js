import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { refreshSession, setAccessToken, setAuthLostHandler, setDevBypass } from '../api/client';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export const ROLE_NAMES = ['user', 'creator', 'moderator', 'admin', 'post_moderator', 'forum_moderator', 'forum_owner'];
export const MODERATION_ROLES = ['admin', 'moderator', 'post_moderator', 'forum_moderator', 'forum_owner'];

const GLOBAL_ROLES = new Set(['admin', 'moderator', 'post_moderator']);

export const ROLE_LABELS = {
  user: 'roles.user',
  creator: 'roles.creator',
  moderator: 'roles.moderator',
  admin: 'roles.admin',
  post_moderator: 'roles.post_moderator',
  forum_moderator: 'roles.forum_moderator',
  forum_owner: 'roles.forum_owner',
};

const roleNameOf = (value) => {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  return value.roleName || value.role || value.name || '';
};

export function normalizeUser(user) {
  if (!user) return null;
  const candidates = [
    user.devRole,
    ...(Array.isArray(user.roles) ? user.roles : []),
    user.role,
  ];
  const roles = [...new Set(candidates.map(roleNameOf).filter(Boolean))];
  return { ...user, roles };
}

export function hasRole(user, role, scope = null) {
  if (!user || !role) return false;
  const names = [
    ...(Array.isArray(user.roles) ? user.roles : []),
    user.role,
    user.devRole,
  ].map(roleNameOf).filter(Boolean);
  if (!names.includes(role)) return false;
  if (!scope) return true;
  if (GLOBAL_ROLES.has(role)) return true;
  const grants = Array.isArray(user.grants) ? user.grants : [];
  if (!grants.length) return false;
  return grants.some((grant) => {
    const name = typeof grant === 'string' ? grant : roleNameOf(grant);
    if (name !== role) return false;
    if (!scope.scopeType && !scope.scopeId) return true;
    return grant?.scopeType === scope.scopeType && String(grant?.scopeId) === String(scope.scopeId);
  });
}

export function hasAnyRole(user, roles = []) {
  return roles.some((role) => hasRole(user, role));
}

export function isAdmin(user) {
  return hasRole(user, 'admin');
}

export function AuthProvider({ children }) {
  const [user, setUserState] = useState(null);
  const [status, setStatus] = useState('loading'); // 'loading' | 'authed' | 'anon'

  const setUser = useCallback((next) => setUserState(normalizeUser(next)), []);

  const apply = useCallback(({ accessToken, user: u }) => {
    setDevBypass(false);
    setAccessToken(accessToken);
    setUser(u);
    setStatus('authed');
    if (u.language) import('../i18n').then(({ default: i18n }) => i18n.changeLanguage(u.language)); // the saved preference wins over the browser guess
  }, [setUser]);

  const clear = useCallback(() => {
    try {
      Object.keys(window.sessionStorage).filter((key) => key.startsWith('acg:landing-redirected:'))
        .forEach((key) => window.sessionStorage.removeItem(key));
    } catch { /* session storage may be disabled by the browser */ }
    setDevBypass(false); setAccessToken(null); setUserState(null); setStatus('anon');
  }, []);

  useEffect(() => {
    setAuthLostHandler(clear);
    refreshSession().then(apply).catch(clear); // restore the session from the refresh cookie
  }, [apply, clear]);

  const reloadUser = useCallback(async () => {
    const { data } = await api.get('/users/me');
    setUser(data.data);
    return data.data;
  }, [setUser]);

  const canRole = useCallback((role, scope) => hasRole(user, role, scope), [user]);

  const value = useMemo(() => ({
    user,
    roles: user?.roles || [],
    status,
    setUser,
    hasRole: canRole,
    isAdmin: isAdmin(user),
    register: async (body) => apply((await api.post('/auth/register', body)).data.data),
    login: async (body) => apply((await api.post('/auth/login', body)).data.data),
    logout: async () => { try { await api.post('/auth/logout'); } finally { clear(); } },
    logoutAll: async () => { try { await api.post('/auth/logout-all'); } finally { clear(); } },
    reloadUser,
    applySession: apply,
  }), [user, status, setUser, canRole, apply, clear, reloadUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import i18n from '../i18n';
import api, { refreshSession, setAccessToken, setAuthLostHandler } from '../api/client';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading'); // 'loading' | 'authed' | 'anon'

  const apply = useCallback(({ accessToken, user: u }) => {
    setAccessToken(accessToken);
    setUser(u);
    setStatus('authed');
    if (u.language) i18n.changeLanguage(u.language); // the saved preference wins over the browser guess
  }, []);

  const clear = useCallback(() => {
    // A later login in the same tab is a new access session and may use its landing preference.
    try {
      Object.keys(window.sessionStorage).filter((key) => key.startsWith('acg:landing-redirected:'))
        .forEach((key) => window.sessionStorage.removeItem(key));
    } catch { /* session storage may be disabled by the browser */ }
    setAccessToken(null); setUser(null); setStatus('anon');
  }, []);

  useEffect(() => {
    setAuthLostHandler(clear);
    refreshSession().then(apply).catch(clear); // restore the session from the refresh cookie
  }, [apply, clear]);

  const value = useMemo(() => ({
    user, status, setUser,
    register: async (body) => apply((await api.post('/auth/register', body)).data.data),
    login: async (body) => apply((await api.post('/auth/login', body)).data.data),
    logout: async () => { try { await api.post('/auth/logout'); } finally { clear(); } },
    reloadUser: async () => { const { data } = await api.get('/users/me'); setUser(data.data); return data.data; },
    applySession: apply,
  }), [user, status, apply, clear]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

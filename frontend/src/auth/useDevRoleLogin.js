import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { dev } from '../api/modules';
import { errorMessage, setDevBypass } from '../api/client';
import { useAuth } from './AuthContext';

export const DEV_ROLES = ['user', 'creator', 'moderator', 'admin'];

export const DEV_ROLE_LANDING = {
  user: '/posts',
  creator: '/creator/tiers',
  moderator: '/posts',
  admin: '/admin/users',
};

const isDevLoginEnabled = () => process.env.NODE_ENV !== 'production'
  && process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER === '1';

export default function useDevRoleLogin() {
  const { applySession, reloadUser, user } = useAuth();
  const navigate = useNavigate();
  const [busyRole, setBusyRole] = useState('');
  const [error, setError] = useState('');
  const [signedInAs, setSignedInAs] = useState('');

  const loginAsRole = useCallback(async (role) => {
    if (!isDevLoginEnabled() || !DEV_ROLES.includes(role)) return false;

    setBusyRole(role);
    setError('');
    setSignedInAs('');

    try {
      const payload = await dev.token(role);
      const devUser = payload.data.user || {};
      const devRole = devUser.devRole || role;
      applySession({ accessToken: payload.data.token, user: devUser });
      await reloadUser();
      setDevBypass(true);
      setSignedInAs(devRole);
      navigate(DEV_ROLE_LANDING[role]);
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setBusyRole('');
    }
  }, [applySession, reloadUser, navigate]);

  const clearError = useCallback(() => setError(''), []);

  return {
    loginAsRole,
    busyRole,
    error,
    signedInAs,
    clearError,
    roles: DEV_ROLES,
    landing: DEV_ROLE_LANDING,
    currentRoles: user?.roles || [],
  };
}

import { useTranslation } from 'react-i18next';
import { hasRole, useAuth } from '../auth/AuthContext';
import ProtectedRoute from './ProtectedRoute';
import UnauthorizedPage from '../features/misc/UnauthorizedPage';

export default function RoleRoute({ roles, requireVerified = false, children }) {
  const { user } = useAuth();
  const { t } = useTranslation();
  const allowedRole = !roles || roles.length === 0 || roles.some((role) => hasRole(user, role));
  const allowedVerification = !requireVerified || user?.accountStatus === 'active';
  const text = allowedRole ? t('unauthorized.verifyText') : t('unauthorized.text');
  return <ProtectedRoute>{allowedRole && allowedVerification ? children : <UnauthorizedPage text={text} />}</ProtectedRoute>;
}

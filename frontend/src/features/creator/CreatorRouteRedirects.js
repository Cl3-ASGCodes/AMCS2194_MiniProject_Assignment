import { Navigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';

export function CreatorContentRedirect() {
  return <Navigate to="/creator/dashboard" replace />;
}

export function CreatorManageRedirect({ target }) {
  const { user, status } = useAuth();
  if (status === 'loading' || !user) return null;
  return <Navigate to={`${target}?creatorId=self&manage=1`} replace />;
}

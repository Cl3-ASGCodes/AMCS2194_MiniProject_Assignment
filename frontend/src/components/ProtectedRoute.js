import { Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth/AuthContext';

export default function ProtectedRoute({ children }) {
  const { status } = useAuth();
  const { t } = useTranslation();
  const location = useLocation();
  if (status === 'loading') return <p className="muted">{t('loading')}</p>;
  if (status === 'anon') return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  return children;
}

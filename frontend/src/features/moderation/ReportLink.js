import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthContext';

// Redirect entry point to the standalone report form on /reports. The form
// page reads targetType/targetId (and optional reportedUserId/returnTo) from
// the query string and locks the target fields. Hidden when the viewer is
// the content owner (the backend also rejects self-reports at submit time).
export default function ReportLink({
  targetType, targetId, reportedUserId, ownerId, className = 'btn ghost', label,
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const auth = useAuth();
  const user = auth?.user;
  const owner = ownerId ?? reportedUserId;

  if (!targetType || targetId == null || targetId === '' || Number.isNaN(Number(targetId))) return null;
  if (user && owner != null && String(user.id) === String(owner)) return null;

  const params = new URLSearchParams({ targetType: String(targetType), targetId: String(targetId) });
  if (reportedUserId != null && reportedUserId !== '') params.set('reportedUserId', String(reportedUserId));
  const returnTo = `${location.pathname}${location.search}`;
  if (returnTo && returnTo !== '/reports') params.set('returnTo', returnTo);

  return (
    <Link className={className} to={`/reports?${params.toString()}`}>
      {label || t('moderation.report', 'Report')}
    </Link>
  );
}

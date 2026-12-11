import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthContext';
import { cleanTag } from '../../utils/userTag';

// Redirect entry point to the standalone report form on /reports. The form
// page reads targetType/targetId (and optional reportedUser/returnTo) from
// the query string and locks the target fields. The reported user is carried
// as a public @tag, never a raw numeric id. Hidden when the viewer is the
// content owner (the backend also rejects self-reports at submit time).
export default function ReportLink({
  targetType, targetId, reportedUser, reportedUserId, ownerId, className = 'btn ghost', label,
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const auth = useAuth();
  const user = auth?.user;
  const owner = ownerId ?? reportedUserId;
  const tagSource = reportedUser
    ?? (typeof reportedUserId === 'string' && !/^\d+$/.test(reportedUserId.trim()) ? reportedUserId : null);
  const tag = cleanTag(tagSource ? String(tagSource) : '');

  if (!targetType || targetId == null || targetId === '') return null;
  if (targetType !== 'user' && Number.isNaN(Number(targetId))) return null;
  if (user && owner != null && String(user.id) === String(owner)) return null;
  if (user && tag && user.username && String(user.username).toLowerCase() === tag.toLowerCase()) return null;

  const params = new URLSearchParams({ targetType: String(targetType), targetId: String(targetId) });
  if (tag) params.set('reportedUser', tag);
  const returnTo = `${location.pathname}${location.search}`;
  if (returnTo && returnTo !== '/reports') params.set('returnTo', returnTo);

  return (
    <Link className={className} to={`/reports?${params.toString()}`}>
      {label || t('moderation.report', 'Report')}
    </Link>
  );
}

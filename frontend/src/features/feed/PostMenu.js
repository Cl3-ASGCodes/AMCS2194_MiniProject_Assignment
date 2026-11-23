import { useTranslation } from 'react-i18next';
import ConfirmButton from '../../components/ConfirmButton';
import ReportForm from '../moderation/ReportForm';
import TranslateButton from './TranslateButton';

export default function PostMenu({
  post, canManage = false, canReport = false, onEdit, onDelete, deleteBusy = false,
  translateTarget = 'en', canTranslate = true, translateNotice = null,
}) {
  const { t } = useTranslation();
  const label = t('common.postMenu');

  return (
    <details className="post-menu" aria-label={label}>
      <summary>{label}</summary>
      <div className="menu-panel">
        {canManage && onEdit && (
          <button type="button" className="link" onClick={onEdit}>{t('posts.edit')}</button>
        )}
        {canManage && onDelete && (
          <ConfirmButton onClick={onDelete} message={t('posts.confirmDelete')} disabled={deleteBusy}>
            {t('posts.delete')}
          </ConfirmButton>
        )}
        {canReport && post?.id && (
          <ReportForm targetType="feed_post" targetId={post.id} reportedUserId={post.authorId} />
        )}
        {canTranslate && <TranslateButton post={post} target={translateTarget} notice={translateNotice} />}
      </div>
    </details>
  );
}

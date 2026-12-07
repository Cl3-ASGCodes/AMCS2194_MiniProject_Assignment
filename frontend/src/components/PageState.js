import { useTranslation } from 'react-i18next';
import Skeleton from './Skeleton';
import { EmptyState, InlineAlert } from './ui';

export default function PageState({ loading, error, empty, onRetry, emptyText, children, skeleton = false, skeletonRows = 3 }) {
  const { t } = useTranslation();
  if (loading) {
    return (
      <div className="state-block" role="status">
        {skeleton ? <Skeleton count={skeletonRows} className="state-skeleton" /> : <span className="spinner" aria-hidden="true" />}
        <p className="muted wrap-anywhere">{t('common.loading')}</p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="state-block">
        <InlineAlert tone="error">{error}</InlineAlert>
        {onRetry && <button type="button" className="ghost" onClick={onRetry}>{t('common.retry')}</button>}
      </div>
    );
  }
  if (empty) {
    return <EmptyState text={emptyText || t('common.empty')} />;
  }
  return typeof children === 'function' ? children() : children;
}

import { useTranslation } from 'react-i18next';
import { InlineAlert } from './ui';

export default function PageState({ loading, error, empty, onRetry, emptyText, children }) {
  const { t } = useTranslation();
  if (loading) {
    return (
      <div className="state-block" role="status">
        <span className="spinner" aria-hidden="true" />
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
    return (
      <div className="state-block">
        <div className="empty-art" aria-hidden="true">ACG</div>
        <p className="muted wrap-anywhere">{emptyText || t('common.empty')}</p>
      </div>
    );
  }
  return typeof children === 'function' ? children() : children;
}

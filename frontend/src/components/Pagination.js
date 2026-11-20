import { useTranslation } from 'react-i18next';

export default function Pagination({ meta, onChange }) {
  const { t } = useTranslation();
  if (!meta) return null;
  const page = meta.page || 1;
  const limit = meta.limit || 20;
  const pages = Math.max(1, Math.ceil((meta.total || 0) / limit));
  return (
    <div className="pagination">
      <button type="button" className="ghost" disabled={page <= 1} onClick={() => onChange({ page: page - 1 })}>
        {t('common.prev')}
      </button>
      <span className="muted">{t('common.pageOf', { page, pages })}</span>
      <button type="button" className="ghost" disabled={!meta.hasMore} onClick={() => onChange({ page: page + 1 })}>
        {t('common.next')}
      </button>
    </div>
  );
}

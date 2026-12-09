import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

export default function Pagination({ meta, onChange }) {
  const { t } = useTranslation();
  const limit = Math.max(1, Number(meta?.limit) || 20);
  const total = Math.max(0, Number(meta?.total) || 0);
  const pages = Math.max(1, Math.ceil(total / limit));
  const rawPage = Number(meta?.page) || 1;
  const page = Math.min(Math.max(rawPage, 1), pages);

  // If the data shrinks (filters or a resize-driven page size change), fall
  // back to the last valid page instead of leaving the view empty.
  useEffect(() => {
    if (meta && rawPage > pages) onChange({ page: pages });
  }, [meta, rawPage, pages, onChange]);

  if (!meta) return null;

  return (
    <nav className="pagination" aria-label={t('common.pagination', 'Pagination')}>
      <button type="button" className="ghost" aria-label={t('common.first')} disabled={page <= 1} onClick={() => onChange({ page: 1 })}>
        «
      </button>
      <button type="button" className="ghost" disabled={page <= 1} onClick={() => onChange({ page: page - 1 })}>
        {t('common.prev')}
      </button>
      <span className="muted" aria-live="polite">{t('common.pageOf', { page, pages })}</span>
      <button type="button" className="ghost" disabled={page >= pages} onClick={() => onChange({ page: page + 1 })}>
        {t('common.next')}
      </button>
      <button type="button" className="ghost" aria-label={t('common.last')} disabled={page >= pages} onClick={() => onChange({ page: pages })}>
        »
      </button>
    </nav>
  );
}

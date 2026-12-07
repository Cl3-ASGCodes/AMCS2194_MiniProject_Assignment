import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

export default function Pagination({ meta, onChange }) {
  const { t } = useTranslation();
  const limit = Number(meta?.limit) || 20;
  const pages = Math.max(1, Math.ceil((Number(meta?.total) || 0) / limit));
  const rawPage = Number(meta?.page) || 1;
  const page = Math.min(Math.max(rawPage, 1), pages);

  useEffect(() => {
    if (meta && rawPage > pages) onChange({ page: pages });
  }, [meta, rawPage, pages, onChange]);

  if (!meta) return null;

  return (
    <div className="pagination">
      <button type="button" className="ghost" aria-label={t('common.first')} disabled={page <= 1} onClick={() => onChange({ page: 1 })}>
        «
      </button>
      <button type="button" className="ghost" disabled={page <= 1} onClick={() => onChange({ page: page - 1 })}>
        {t('common.prev')}
      </button>
      <span className="muted">{t('common.pageOf', { page, pages })}</span>
      <button type="button" className="ghost" disabled={page >= pages} onClick={() => onChange({ page: page + 1 })}>
        {t('common.next')}
      </button>
      <button type="button" className="ghost" aria-label={t('common.last')} disabled={page >= pages} onClick={() => onChange({ page: pages })}>
        »
      </button>
    </div>
  );
}

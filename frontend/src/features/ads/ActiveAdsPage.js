import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ads } from '../../api/modules';
import { errorMessage } from '../../api/client';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { formatDate, LimitedText, PageHeader, StatusBadge } from '../../components/ui';

export default function ActiveAdsPage() {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ data: [], meta: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const tracked = useRef(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await ads.listActive({ page, limit: 20 });
      setResult({ data: res?.data || [], meta: res?.meta || null });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    result.data.forEach((ad) => {
      if (tracked.current.has(ad.id)) return;
      tracked.current.add(ad.id);
      ads.recordEvent(ad.id, 'impression').catch(() => {});
    });
  }, [result.data]);

  const recordClick = (id) => ads.recordEvent(id, 'click').catch(() => {});

  return (
    <>
      <PageHeader eyebrow={t('ux.discover')} title={t('ads.title')} />
      <PageState loading={loading} error={error} onRetry={load} empty={!result.data.length} emptyText={t('ads.empty')}>
        <>
          <div className="quick-grid">
            {result.data.map((ad) => {
              const period = [formatDate(ad.startDate, i18n.language), formatDate(ad.endDate, i18n.language)].filter(Boolean).join(' – ');
              return (
                <article className="card sponsor-card" key={ad.id}>
                  <div className="status-line">
                    <StatusBadge tone="info">{t('feed.adLabel')}</StatusBadge>
                    <StatusBadge tone="success">{t('ux.statusActive')}</StatusBadge>
                  </div>
                  <h2><LimitedText>{ad.adTitle}</LimitedText></h2>
                  {ad.adContent && <p className="clamp-two wrap-anywhere" title={typeof ad.adContent === 'string' ? ad.adContent : undefined}>{ad.adContent}</p>}
                  {ad.mediaUrl &&                 <a href={ad.mediaUrl} target="_blank" rel="noreferrer" onClick={() => recordClick(ad.id)}><LimitedText title={ad.mediaUrl}>{ad.mediaUrl}</LimitedText></a>
}
                  <p className="muted">{t('ads.period')}{period ? `: ${period}` : ''}</p>
                </article>
              );
            })}
          </div>
          <Pagination meta={result.meta} onChange={({ page: next }) => setPage(next)} />
        </>
      </PageState>
    </>
  );
}

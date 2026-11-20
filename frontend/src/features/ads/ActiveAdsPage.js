import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ads } from '../../api/modules';
import { errorMessage } from '../../api/client';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';

const displayDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
};

export default function ActiveAdsPage() {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ data: [], meta: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  return (
    <>
      <div className="card">
        <h1>{t('ads.title')}</h1>
        <PageState loading={loading} error={error} onRetry={load} empty={!result.data.length} emptyText={t('ads.empty')}>
          <div>
            {result.data.map((ad) => {
              const period = [displayDate(ad.startDate), displayDate(ad.endDate)].filter(Boolean).join(' – ');
              return (
                <div className="item" key={ad.id}>
                  <strong>{ad.adTitle}</strong>
                  {ad.adContent && <div>{ad.adContent}</div>}
                  {ad.mediaUrl && <a href={ad.mediaUrl} target="_blank" rel="noreferrer">{ad.mediaUrl}</a>}
                  <div className="muted">{t('ads.period')}{period ? `: ${period}` : ''}</div>
                </div>
              );
            })}
            <Pagination meta={result.meta} onChange={({ page: next }) => setPage(next)} />
          </div>
        </PageState>
      </div>
    </>
  );
}

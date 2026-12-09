import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ads } from '../../api/modules';
import { errorMessage } from '../../api/client';
import PagedState from '../../components/PagedState';
import { formatDate, InlineAlert, LimitedText, PageHeader, PagedCollection, StatusBadge, StatusLine } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import useResponsivePageSize from '../../hooks/useResponsivePageSize';

const EMPTY_ROWS = [];

export default function ActiveAdsPage() {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState(1);
  const limit = useResponsivePageSize({
    minItemWidth: 210,
    gap: 14,
    itemHeight: 320,
    minRows: 2,
    maxRows: 5,
    min: 6,
    max: 40,
  });
  const [eventError, setEventError] = useState('');
  const tracked = useRef(new Set());
  const loaders = useMemo(() => ({
    ads: (params, { signal }) => ads.listActive(params, { signal }),
  }), []);
  const params = useMemo(() => ({ ads: { page, limit } }), [page, limit]);
  const { sections, retry, refresh } = useAsyncSections(loaders, params);
  const section = sections.ads;
  const rows = section.data || EMPTY_ROWS;

  useEffect(() => {
    rows.forEach((ad) => {
      if (!ad?.id || tracked.current.has(ad.id)) return;
      tracked.current.add(ad.id);
      ads.recordEvent(ad.id, 'impression').catch((err) => setEventError(errorMessage(err)));
    });
  }, [rows]);

  const recordClick = (id) => {
    ads.recordEvent(id, 'click').catch((err) => setEventError(errorMessage(err)));
  };

  return (
    <PagedCollection
      header={(
        <>
          <PageHeader
            eyebrow={t('ux.discover')}
            title={t('ads.title')}
            actions={(
              <button type="button" className="btn ghost" disabled={section.loading} onClick={refresh}>
                {t('common.refresh')}
              </button>
            )}
          />
          {eventError && <InlineAlert tone="error">{eventError}</InlineAlert>}
        </>
      )}
      state={(
        <PagedState
          loading={section.loading}
          error={section.error}
          onRetry={() => retry('ads')}
          empty={!rows.length}
          emptyText={t('ads.empty')}
          meta={section.meta}
          onPageChange={setPage}
        >
          {() => (
            <>
              <div className="quick-grid">
                {rows.map((ad) => {
                  const period = [formatDate(ad.startDate, i18n.language), formatDate(ad.endDate, i18n.language)].filter(Boolean).join(' – ');
                  return (
                    <article className="card sponsor-card" key={ad.id}>
                      <StatusLine>
                        <StatusBadge tone="info">{t('feed.adLabel')}</StatusBadge>
                        <StatusBadge tone="success">{t('ux.statusActive')}</StatusBadge>
                      </StatusLine>
                      <h2><LimitedText>{ad.adTitle}</LimitedText></h2>
                      {ad.adContent && (
                        <p className="clamp-two wrap-anywhere" title={typeof ad.adContent === 'string' ? ad.adContent : undefined}>
                          {ad.adContent}
                        </p>
                      )}
                      {ad.mediaUrl && (
                        <a href={ad.mediaUrl} target="_blank" rel="noreferrer" onClick={() => recordClick(ad.id)}>
                          <LimitedText title={ad.mediaUrl}>{ad.mediaUrl}</LimitedText>
                        </a>
                      )}
                      <p className="muted">{t('ads.period')}{period ? `: ${period}` : ''}</p>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </PagedState>
      )}
    />
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import PageState from '../../components/PageState';
import { ChipFilter, InlineAlert, LimitedText, PageHeader, StatusBadge, formatDate } from '../../components/ui';
import useAdminDashboardData from './useAdminDashboardData';

const DAY = 86_400_000;
const RANGES = ['7d', '30d', '90d'];
const GROUPINGS = ['day', 'category', 'status', 'targetType'];
const ERROR_LEVELS = ['400', '500'];

const rangeParams = (range) => {
  const days = range === '90d' ? 90 : range === '30d' ? 30 : 7;
  const to = new Date();
  const from = new Date(to.getTime() - days * DAY);
  return { from: from.toISOString(), to: to.toISOString(), page: 1, limit: 10 };
};

function KpiCard({ label, value, hint, tone = 'neutral' }) {
  return (
    <article className="kpi-card">
      <p className="eyebrow wrap-anywhere">{label}</p>
      <strong className="kpi-value wrap-anywhere">{value}</strong>
      {hint && <span className="kpi-hint"><StatusBadge tone={tone}>{hint}</StatusBadge></span>}
    </article>
  );
}

export default function AdminDashboardPage() {
  const { t, i18n } = useTranslation();
  const [range, setRange] = useState('7d');
  const [settledRange, setSettledRange] = useState(range);
  const [groupBy, setGroupBy] = useState('day');
  const [statusMin, setStatusMin] = useState('400');

  useEffect(() => {
    const timer = setTimeout(() => setSettledRange(range), 300);
    return () => clearTimeout(timer);
  }, [range]);

  const params = useMemo(() => ({
    ...rangeParams(settledRange),
    groupBy,
    statusMin,
  }), [settledRange, groupBy, statusMin]);

  const { sections, refresh, retry } = useAdminDashboardData(params);
  const number = (value) => new Intl.NumberFormat(i18n.language).format(Number(value || 0));
  const percent = (value) => `${Number(value || 0).toFixed(2)}%`;
  const failed = Object.entries(sections).filter(([, section]) => section.error);
  const refreshing = Object.values(sections).some((section) => section.loading);

  const overview = sections.overview.data;
  const adRows = sections.ads.data || [];
  const reportRows = sections.reports.data || [];
  const errorRows = sections.errors.data || [];

  const statusTone = (status) => (status === 'open' || status >= 500 ? 'error' : status === 'reviewing' || status >= 400 ? 'warning' : 'success');
  const labelFor = (section, key, fallback) => {
    const path = `dashboard.${section}.${key}`;
    const translated = t(path);
    return translated === path ? fallback : translated;
  };

  return (
    <>
      <PageHeader
        eyebrow={t('ux.manage')}
        title={t('dashboard.title')}
        description={t('dashboard.description')}
        actions={(
          <button type="button" className="btn" disabled={refreshing} onClick={refresh}>
            {refreshing ? '…' : t('dashboard.refresh')}
          </button>
        )}
      />

      <div className="dashboard-controls">
        <span className="muted">{t('dashboard.range')}</span>
        <ChipFilter
          label={t('dashboard.range')}
          value={range}
          onChange={setRange}
          options={RANGES.map((key) => ({ value: key, label: t(`dashboard.${key}`) }))}
        />
      </div>

      {failed.length > 0 && (
        <div className="dashboard-inline-alerts">
          {failed.map(([name, section]) => (
            <InlineAlert key={name} tone="error">
              {t(`dashboard.sections.${name}`)}: {section.error}
              <button type="button" className="link-button" onClick={() => retry(name)}>{t('common.retry')}</button>
            </InlineAlert>
          ))}
        </div>
      )}

      <PageState
        loading={sections.overview.loading}
        error={sections.overview.error}
        onRetry={() => retry('overview')}
        empty={!overview}
        emptyText={t('common.empty')}
      >
        {overview && (
          <div className="dashboard-kpis">
            <KpiCard label={t('dashboard.impressions')} value={number(overview.ads?.impressions)} hint={t('dashboard.ads')} tone="info" />
            <KpiCard label={t('dashboard.clicks')} value={number(overview.ads?.clicks)} hint={percent(overview.ads?.ctr)} tone="success" />
            <KpiCard label={t('dashboard.requests')} value={number(overview.requests?.total)} hint={t('dashboard.requestsHint')} />
            <KpiCard label={t('dashboard.errorRate')} value={percent(overview.requests?.errorRate)} hint={`${number(overview.requests?.errors)} ${t('dashboard.errors')}`} tone="warning" />
            <KpiCard label={t('dashboard.suspicious')} value={number(overview.reports?.suspicious)} hint={`${number(overview.reports?.open)} ${t('dashboard.open')}`} tone="error" />
            <KpiCard label={t('dashboard.avgResponse')} value={`${number(overview.requests?.avgResponseMs)} ms`} hint={t('dashboard.reports')} />
          </div>
        )}
      </PageState>

      <div className="dashboard-grid">
        <section className="card">
          <h2>{t('dashboard.adsTitle')}</h2>
          <PageState
            loading={sections.ads.loading}
            error={sections.ads.error}
            onRetry={() => retry('ads')}
            empty={!adRows.length}
            emptyText={t('dashboard.adsEmpty')}
          >
            {adRows.length > 0 && (
              <div className="dashboard-table-wrap">
                <table className="data-table">
                  <thead><tr><th>{t('dashboard.ads')}</th><th>{t('dashboard.impressions')}</th><th>{t('dashboard.clicks')}</th><th>{t('dashboard.ctr')}</th></tr></thead>
                  <tbody>
                    {adRows.map((ad) => (
                      <tr key={ad.id}>
                        <td><LimitedText title={ad.adTitle}>{ad.adTitle || `#${ad.id}`}</LimitedText></td>
                        <td>{number(ad.impressions)}</td>
                        <td>{number(ad.clicks)}</td>
                        <td>
                          <div className="ctr-cell">
                            <span className="mini-bar" aria-hidden="true"><span style={{ width: `${Math.min(100, Number(ad.ctr || 0))}%` }} /></span>
                            <span>{percent(ad.ctr)}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </PageState>
        </section>

        <section className="card">
          <div className="shelf-head">
            <h2>{t('dashboard.reportsTitle')}</h2>
            <ChipFilter
              label={t('dashboard.groupBy')}
              value={groupBy}
              onChange={setGroupBy}
              options={GROUPINGS.map((key) => ({ value: key, label: t(`dashboard.groupByOptions.${key}`) }))}
            />
          </div>
          <PageState
            loading={sections.reports.loading}
            error={sections.reports.error}
            onRetry={() => retry('reports')}
            empty={!reportRows.length}
            emptyText={t('dashboard.reportsEmpty')}
          >
            {reportRows.length > 0 && (
              <div className="dashboard-table-wrap">
                <table className="data-table">
                  <thead><tr><th>{t(`dashboard.groupByOptions.${groupBy}`)}</th><th>{t('dashboard.total')}</th><th>{t('dashboard.suspicious')}</th></tr></thead>
                  <tbody>
                    {reportRows.map((row) => (
                      <tr key={`${groupBy}-${row.label}`}>
                        <td><LimitedText>{labelFor('labels', row.label, row.label)}</LimitedText></td>
                        <td>{number(row.total)}</td>
                        <td>{number(row.suspicious)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </PageState>
        </section>
      </div>

      <section className="card">
        <div className="shelf-head">
          <h2>{t('dashboard.errorsTitle')}</h2>
          <ChipFilter
            label={t('dashboard.minStatus')}
            value={statusMin}
            onChange={setStatusMin}
            options={ERROR_LEVELS.map((key) => ({ value: key, label: `${key}+` }))}
          />
        </div>
        <PageState
          loading={sections.errors.loading}
          error={sections.errors.error}
          onRetry={() => retry('errors')}
          empty={!errorRows.length}
          emptyText={t('dashboard.errorsEmpty')}
        >
          {errorRows.length > 0 && (
            <div className="dashboard-table-wrap">
              <table className="data-table">
                <thead><tr><th>{t('dashboard.time')}</th><th>{t('dashboard.request')}</th><th>{t('common.status')}</th><th>{t('dashboard.errors')}</th></tr></thead>
                <tbody>
                  {errorRows.map((row) => (
                    <tr key={row.id}>
                      <td>{formatDate(row.createdAt, i18n.language)}</td>
                      <td>
                        <LimitedText title={row.path}>{row.method} {row.path}</LimitedText>
                        <span className="muted">{row.errorCode || '—'}</span>
                      </td>
                      <td><StatusBadge tone={statusTone(row.status)}>{row.status}</StatusBadge></td>
                      <td><LimitedText title={row.message}>{row.message || '—'}</LimitedText></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </PageState>
      </section>
    </>
  );
}

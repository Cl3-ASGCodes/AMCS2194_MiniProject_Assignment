import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { admin } from '../../api/modules';
import { RANGES, rangeParams } from '../../config/dashboard';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import {
  ChipFilter, DashboardShell, DataTable, InlineAlert, KpiCard, LimitedText, MiniBar, PageHeader, SectionPanel,
  StatusBadge, formatDate, formatNumber, formatPercent, translatedLabel,
} from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import useResponsivePageSize from '../../hooks/useResponsivePageSize';

const GROUPINGS = ['day', 'category', 'status', 'targetType'];
const ERROR_LEVELS = ['400', '500'];

export default function AdminDashboardPage() {
  const { t, i18n } = useTranslation();
  const [range, setRange] = useState('7d');
  const debouncedRange = useDebouncedValue(range, 300);
  const [groupBy, setGroupBy] = useState('day');
  const [statusMin, setStatusMin] = useState('400');
  const [adsPage, setAdsPage] = useState(1);
  const [errorsPage, setErrorsPage] = useState(1);
  const tableLimit = useResponsivePageSize({
    fixedColumns: 1,
    itemHeight: 56,
    gap: 0,
    minRows: 6,
    maxRows: 15,
    min: 10,
    max: 50,
  });

  const params = useMemo(() => {
    const base = { ...rangeParams(debouncedRange, 1), groupBy, statusMin };
    return {
      overview: base,
      ads: { ...base, page: adsPage, limit: tableLimit },
      reports: base,
      errors: { ...base, page: errorsPage, limit: tableLimit },
    };
  }, [debouncedRange, groupBy, statusMin, adsPage, errorsPage, tableLimit]);

  const { sections, refresh, retry } = useAsyncSections({
    overview: admin.dashboardOverview,
    ads: admin.dashboardAds,
    reports: admin.dashboardReports,
    errors: admin.dashboardErrors,
  }, params, { formatError: (err) => errorMessage(err) });

  const number = (value) => formatNumber(value, i18n.language);
  const percent = (value) => formatPercent(value);
  const failed = Object.entries(sections).filter(([, section]) => section.error);
  const refreshing = Object.values(sections).some((section) => section.loading);

  const overview = sections.overview.data;
  const adRows = Array.isArray(sections.ads.data) ? sections.ads.data : [];
  const reportRows = Array.isArray(sections.reports.data) ? sections.reports.data : [];
  const errorRows = Array.isArray(sections.errors.data) ? sections.errors.data : [];

  const statusTone = (status) => (
    status === 'open' || status >= 500 ? 'error' : status === 'reviewing' || status >= 400 ? 'warning' : 'success'
  );

  const adColumns = [
    { key: 'adTitle', label: t('dashboard.ads'), render: (ad) => <LimitedText title={ad.adTitle}>{ad.adTitle || `#${ad.id}`}</LimitedText> },
    { key: 'impressions', label: t('dashboard.impressions'), render: (ad) => number(ad.impressions) },
    { key: 'clicks', label: t('dashboard.clicks'), render: (ad) => number(ad.clicks) },
    {
      key: 'ctr',
      label: t('dashboard.ctr'),
      render: (ad) => (
        <MiniBar
          value={ad.ctr}
          max={100}
          label={percent(ad.ctr)}
          ariaLabel={`${t('dashboard.ctr')} ${ad.adTitle || ad.id}`}
        />
      ),
    },
  ];

  const reportColumns = [
    {
      key: 'label',
      label: t(`dashboard.groupByOptions.${groupBy}`),
      render: (row) => <LimitedText>{translatedLabel(t, `dashboard.labels.${row.label}`, row.label)}</LimitedText>,
    },
    { key: 'total', label: t('dashboard.total'), render: (row) => number(row.total) },
    { key: 'suspicious', label: t('dashboard.suspicious'), render: (row) => number(row.suspicious) },
  ];

  const errorColumns = [
    { key: 'time', label: t('dashboard.time'), render: (row) => formatDate(row.createdAt, i18n.language) },
    {
      key: 'request',
      label: t('dashboard.request'),
      render: (row) => (
        <>
          <LimitedText title={row.path}>{row.method} {row.path}</LimitedText>
          <span className="muted">{row.errorCode || '—'}</span>
        </>
      ),
    },
    { key: 'status', label: t('common.status'), render: (row) => <StatusBadge tone={statusTone(row.status)}>{row.status}</StatusBadge> },
    { key: 'message', label: t('dashboard.errors'), render: (row) => <LimitedText title={row.message}>{row.message || '—'}</LimitedText> },
  ];

  return (
    <>
      <DashboardShell
        header={(
          <PageHeader
            eyebrow={t('ux.manage')}
            title={t('dashboard.title')}
            description={t('dashboard.description')}
            actions={(
              <button type="button" className="btn" disabled={refreshing} onClick={refresh}>
                {refreshing ? t('common.busy') : t('dashboard.refresh')}
              </button>
            )}
          />
        )}
        controls={(
          <>
            <span className="muted">{t('dashboard.range')}</span>
            <ChipFilter
              label={t('dashboard.range')}
              value={range}
              onChange={setRange}
              options={RANGES.map((key) => ({ value: key, label: t(`dashboard.${key}`) }))}
            />
          </>
        )}
        alerts={failed.length > 0 ? failed.map(([name, section]) => (
          <InlineAlert key={name} tone="error">
            {translatedLabel(t, `dashboard.sections.${name}`, name)}: {section.error}
            <button type="button" className="link" onClick={() => retry(name)}>{t('common.retry')}</button>
          </InlineAlert>
        )) : null}
        kpis={(
          <PageState loading={sections.overview.loading} empty={!overview} emptyText={t('common.empty')}>
            {() => (
              <div className="dashboard-kpis">
                <KpiCard label={t('dashboard.impressions')} value={number(overview.ads?.impressions)} hint={t('dashboard.ads')} tone="info" />
                <KpiCard label={t('dashboard.clicks')} value={number(overview.ads?.clicks)} hint={percent(overview.ads?.ctr)} tone="success" />
                <KpiCard label={t('dashboard.requests')} value={number(overview.requests?.total)} hint={t('dashboard.requestsHint')} />
                <KpiCard label={t('dashboard.errorRate')} value={percent(overview.requests?.errorRate)} hint={`${number(overview.requests?.errors)} ${t('dashboard.errors')}`} tone="warning" />
                <KpiCard label={t('dashboard.suspicious')} value={number(overview.reports?.suspicious)} hint={`${number(overview.reports?.open)} ${t('dashboard.open')}`} tone="error" />
                <KpiCard label={t('dashboard.avgResponse')} value={`${number(overview.requests?.avgResponseMs)} ms`} hint={t('dashboard.requests')} />
              </div>
            )}
          </PageState>
        )}
        sections={(
          <>
            <SectionPanel title={t('dashboard.adsTitle')}>
              <PageState loading={sections.ads.loading} empty={!adRows.length} emptyText={t('dashboard.adsEmpty')}>
                {() => (
                  <DataTable
                    className="dashboard-table-wrap"
                    ariaLabel={t('dashboard.adsTitle')}
                    scrollable
                    maxHeight={360}
                    scrollLabel={t('dashboard.adsTitle')}
                    rowKey="id"
                    columns={adColumns}
                    rows={adRows}
                  />
                )}
              </PageState>
              <Pagination meta={sections.ads.meta} onChange={({ page }) => setAdsPage(page)} />
            </SectionPanel>

            <SectionPanel
              title={t('dashboard.reportsTitle')}
              actions={(
                <ChipFilter
                  label={t('dashboard.groupBy')}
                  value={groupBy}
                  onChange={setGroupBy}
                  options={GROUPINGS.map((key) => ({ value: key, label: t(`dashboard.groupByOptions.${key}`) }))}
                />
              )}
            >
              <PageState loading={sections.reports.loading} empty={!reportRows.length} emptyText={t('dashboard.reportsEmpty')}>
                {() => (
                  <DataTable
                    className="dashboard-table-wrap"
                    ariaLabel={t('dashboard.reportsTitle')}
                    scrollable
                    maxHeight={360}
                    scrollLabel={t('dashboard.reportsTitle')}
                    rowKey={(row, index) => `${groupBy}-${row.label ?? index}`}
                    columns={reportColumns}
                    rows={reportRows}
                  />
                )}
              </PageState>
            </SectionPanel>
          </>
        )}
      />

      <SectionPanel
        title={t('dashboard.errorsTitle')}
        actions={(
          <ChipFilter
            label={t('dashboard.minStatus')}
            value={statusMin}
            onChange={setStatusMin}
            options={ERROR_LEVELS.map((key) => ({ value: key, label: `${key}+` }))}
          />
        )}
      >
        <PageState loading={sections.errors.loading} empty={!errorRows.length} emptyText={t('dashboard.errorsEmpty')}>
          {() => (
            <DataTable
              className="dashboard-table-wrap"
              ariaLabel={t('dashboard.errorsTitle')}
              scrollable
              maxHeight={420}
              scrollLabel={t('dashboard.errorsTitle')}
              rowKey="id"
              columns={errorColumns}
              rows={errorRows}
            />
          )}
        </PageState>
        <Pagination meta={sections.errors.meta} onChange={({ page }) => setErrorsPage(page)} />
      </SectionPanel>
    </>
  );
}

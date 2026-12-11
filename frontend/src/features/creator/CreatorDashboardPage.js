import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { creatorDashboard } from '../../api/modules';
import { hasRole, useAuth } from '../../auth/AuthContext';
import BecomeCreatorPrompt from './BecomeCreatorPrompt';
import { RANGES, rangeParams } from '../../config/dashboard';
import { statusLabel, statusTone } from '../../config/status';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import {
  AuthorLink, ChipFilter, DashboardShell, DataTable, InlineAlert, KpiCard, LimitedText, MiniBar, PageHeader,
  SectionPanel, StatusBadge, formatDate, formatNumber, translatedLabel,
} from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import useResponsivePageSize from '../../hooks/useResponsivePageSize';

const SECTION_LABELS = {
  overview: 'social.creatorDashboard',
  supporters: 'social.supporters',
  income: 'social.income',
  activity: 'social.activity',
};

const ACTIVITY_KEYS = {
  tip: 'social.sendTip',
  purchase: 'social.totalSales',
  subscription: 'social.subscribe',
  follow: 'social.followers',
  post: 'social.postsByCreator',
};

export default function CreatorDashboardPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const isCreator = hasRole(user, 'creator') || hasRole(user, 'admin');
  const [range, setRange] = useState('7d');
  const debouncedRange = useDebouncedValue(range, 300);
  const [supportersPage, setSupportersPage] = useState(1);
  const [activityPage, setActivityPage] = useState(1);
  const tableLimit = useResponsivePageSize({
    fixedColumns: 1,
    itemHeight: 56,
    gap: 0,
    minRows: 6,
    maxRows: 15,
    min: 10,
    max: 50,
  });

  useEffect(() => {
    setSupportersPage(1);
    setActivityPage(1);
  }, [debouncedRange]);

  const params = useMemo(() => {
    const base = rangeParams(debouncedRange);
    return {
      overview: base,
      supporters: { ...base, page: supportersPage, limit: tableLimit },
      income: base,
      activity: { ...base, page: activityPage, limit: tableLimit },
    };
  }, [debouncedRange, supportersPage, activityPage, tableLimit]);

  const { sections, refresh, retry } = useAsyncSections({
    overview: creatorDashboard.overview,
    supporters: creatorDashboard.supporters,
    income: creatorDashboard.income,
    activity: creatorDashboard.activity,
  }, params, { formatError: (err) => errorMessage(err) });

  const number = (value) => formatNumber(value, i18n.language);
  const failed = Object.entries(sections).filter(([, section]) => section.error);
  const refreshing = Object.values(sections).some((section) => section.loading);

  const overview = sections.overview.data;
  const income = sections.income.data;
  const totals = income?.totals || {};
  const currencyRows = Array.isArray(totals.byCurrency)
    ? totals.byCurrency
    : Array.isArray(income?.byCurrency) ? income.byCurrency : [];
  const timeSeries = Array.isArray(income?.timeSeries) ? income.timeSeries : [];
  const supporterData = sections.supporters.data;
  const supporterRows = Array.isArray(supporterData) ? supporterData : supporterData?.data || [];
  const activityData = sections.activity.data;
  const activityRows = Array.isArray(activityData) ? activityData : activityData?.data || [];
  const maxNet = Math.max(...timeSeries.map((row) => Number(row.netBaseCurrency) || 0), 1);

  const activityLabel = (value) => (
    ACTIVITY_KEYS[value] ? translatedLabel(t, ACTIVITY_KEYS[value], value) : value
  );
  const emptyCell = <span className="muted">—</span>;

  const supporterColumns = [
    {
      key: 'author',
      label: t('social.supporters'),
      render: (row) => <AuthorLink author={row.author} authorId={row.userId} compact />,
    },
    { key: 'tierName', label: t('social.tier'), render: (row) => (row.tierName ? <LimitedText>{row.tierName}</LimitedText> : emptyCell) },
    { key: 'price', label: t('common.amount'), render: (row) => number(row.price) },
    {
      key: 'status',
      label: t('common.status'),
      render: (row) => <StatusBadge tone={statusTone('creatorSubscription', row.status)}>{statusLabel(t, 'creatorSubscription', row.status)}</StatusBadge>,
    },
    { key: 'startDate', label: t('subscriptions.startDate'), render: (row) => formatDate(row.startDate, i18n.language) },
    { key: 'endDate', label: t('subscriptions.endDate'), render: (row) => formatDate(row.endDate, i18n.language) },
  ];

  const timeSeriesColumns = [
    { key: 'date', label: t('dashboard.time'), render: (row) => formatDate(row.date, i18n.language) },
    { key: 'currency', label: t('common.currency'), render: (row) => row.currency || emptyCell },
    { key: 'gross', label: t('social.gross'), render: (row) => number(row.grossBaseCurrency) },
    { key: 'fees', label: t('social.fees'), render: (row) => number(row.platformFeeBaseCurrency) },
    {
      key: 'net',
      label: t('social.net'),
      render: (row) => (
        <MiniBar
          value={row.netBaseCurrency}
          max={maxNet}
          label={number(row.netBaseCurrency)}
          ariaLabel={`${t('social.net')} ${formatDate(row.date, i18n.language)}`}
        />
      ),
    },
  ];

  const byCurrencyColumns = [
    { key: 'currency', label: t('common.currency'), render: (row) => row.currency || emptyCell },
    { key: 'gross', label: t('social.gross'), render: (row) => number(row.grossBaseCurrency) },
    { key: 'fees', label: t('social.fees'), render: (row) => number(row.platformFeeBaseCurrency) },
    { key: 'net', label: t('social.net'), render: (row) => number(row.netBaseCurrency) },
  ];

  const activityColumns = [
    { key: 'type', label: t('social.type'), render: (row) => <StatusBadge>{activityLabel(row.type)}</StatusBadge> },
    {
      key: 'actor',
      label: t('social.actor'),
      render: (row) => (row.actor || row.actorId
        ? <AuthorLink author={row.actor} authorId={row.actorId ?? row.actor?.userId} compact />
        : emptyCell),
    },
    {
      key: 'amount',
      label: t('common.amount'),
      render: (row) => (row.amount == null ? emptyCell : <>{number(row.amount)} {row.currency || ''}</>),
    },
    {
      key: 'detail',
      label: t('common.details'),
      render: (row) => (row.tierName || row.postContent
        ? <LimitedText title={row.postContent || row.tierName}>{row.tierName || row.postContent}</LimitedText>
        : emptyCell),
    },
    { key: 'createdAt', label: t('dashboard.time'), render: (row) => formatDate(row.createdAt, i18n.language) },
  ];

  return (
    <DashboardShell
      header={(
        <PageHeader
          eyebrow={t('ux.manage')}
          title={t('social.creatorDashboard')}
          description={t('social.dashboardDescription')}
          actions={(
            <button type="button" className="btn" disabled={refreshing} onClick={refresh}>
              {refreshing ? t('common.busy') : t('social.refresh')}
            </button>
          )}
        />
      )}
      controls={isCreator ? (
        <>
          <span className="muted">{t('dashboard.range')}</span>
          <ChipFilter
            label={t('dashboard.range')}
            value={range}
            onChange={setRange}
            options={RANGES.map((key) => ({ value: key, label: t(`dashboard.${key}`) }))}
          />
        </>
      ) : null}
      alerts={(
        <>
          {!isCreator && <BecomeCreatorPrompt />}
          {isCreator && failed.map(([name, section]) => (
            <InlineAlert key={name} tone="error">
              {t(SECTION_LABELS[name] || 'social.creatorDashboard')}: {section.error}
              <button type="button" className="link" onClick={() => retry(name)}>{t('common.retry')}</button>
            </InlineAlert>
          ))}
        </>
      )}
      kpis={isCreator ? (
        <PageState
          loading={sections.overview.loading}
          error={sections.overview.error}
          onRetry={() => retry('overview')}
          empty={!overview}
          emptyText={t('common.empty')}
        >
          {() => (
            <>
              <KpiCard label={t('social.activeSupporters')} value={number(overview.activeSupporters)} />
              <KpiCard label={t('social.newSupporters')} value={number(overview.newSupporters)} />
              <KpiCard label={t('social.cancelledSupporters')} value={number(overview.cancelledSupporters)} />
              <KpiCard label={t('social.totalTips')} value={number(overview.totalTips)} />
              <KpiCard label={t('social.totalSales')} value={number(overview.totalItemSales)} />
              <KpiCard label={t('social.subscriptionRevenue')} value={number(overview.totalSubscriptionRevenue)} />
              <KpiCard label={t('social.followerCount')} value={number(overview.followerCount)} />
              <KpiCard label={t('social.tierCount')} value={number(overview.tierCount)} />
              <KpiCard label={t('social.itemCount')} value={number(overview.itemCount)} />
            </>
          )}
        </PageState>
      ) : null}
      sections={isCreator ? (
        <>
          <SectionPanel title={t('social.supporters')}>
        <PageState
          loading={sections.supporters.loading}
          error={sections.supporters.error}
          onRetry={() => retry('supporters')}
          empty={!supporterRows.length}
          emptyText={t('social.noSupporters')}
        >
          {() => (
            <DataTable
              className="dashboard-table-wrap"
              ariaLabel={t('social.supporters')}
              scrollable
              maxHeight={320}
              scrollLabel={t('social.supporters')}
              rowKey={(row, index) => `${row.userId}-${row.tierId}-${index}`}
              columns={supporterColumns}
              rows={supporterRows}
            />
          )}
        </PageState>
        <Pagination meta={sections.supporters.meta} onChange={({ page }) => setSupportersPage(page)} />
      </SectionPanel>

      <SectionPanel title={t('social.income')} description={t('social.baseCurrencyNote')}>
        <PageState
          loading={sections.income.loading}
          error={sections.income.error}
          onRetry={() => retry('income')}
          empty={!income}
          emptyText={t('social.noIncome')}
        >
          {() => (
            <>
              <div className="dashboard-kpis">
                <KpiCard label={t('social.gross')} value={number(totals.grossBaseCurrency)} />
                <KpiCard label={t('social.fees')} value={number(totals.platformFeeBaseCurrency)} />
                <KpiCard label={t('social.net')} value={number(totals.netBaseCurrency)} />
              </div>

              <PageState loading={sections.income.loading} empty={!timeSeries.length} emptyText={t('social.noIncome')}>
                {() => (
                  <DataTable
                    className="dashboard-table-wrap"
                    ariaLabel={t('social.income')}
                    scrollable
                    maxHeight={280}
                    scrollLabel={t('social.income')}
                    rowKey={(row, index) => `${row.date}-${row.currency}-${index}`}
                    columns={timeSeriesColumns}
                    rows={timeSeries}
                  />
                )}
              </PageState>

              <PageState loading={sections.income.loading} empty={!currencyRows.length} emptyText={t('social.noIncome')}>
                {() => (
                  <DataTable
                    className="dashboard-table-wrap"
                    ariaLabel={t('social.byCurrency')}
                    scrollable
                    maxHeight={280}
                    scrollLabel={t('social.byCurrency')}
                    rowKey={(row) => row.currency}
                    columns={byCurrencyColumns}
                    rows={currencyRows}
                  />
                )}
              </PageState>
            </>
          )}
        </PageState>
      </SectionPanel>

      <SectionPanel title={t('social.activity')}>
        <PageState
          loading={sections.activity.loading}
          error={sections.activity.error}
          onRetry={() => retry('activity')}
          empty={!activityRows.length}
          emptyText={t('social.noActivity')}
        >
          {() => (
            <DataTable
              className="dashboard-table-wrap"
              ariaLabel={t('social.activity')}
              scrollable
              maxHeight={360}
              scrollLabel={t('social.activity')}
              rowKey={(row, index) => `${row.type}-${row.id}-${index}`}
              columns={activityColumns}
              rows={activityRows}
            />
          )}
        </PageState>
        <Pagination meta={sections.activity.meta} onChange={({ page }) => setActivityPage(page)} />
      </SectionPanel>
        </>
      ) : null}
    />
  );
}

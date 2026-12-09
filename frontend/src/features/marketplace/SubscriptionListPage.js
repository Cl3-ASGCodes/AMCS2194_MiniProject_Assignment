import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { subscriptions } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { STATUS_VALUES, statusLabel, statusTone } from '../../config/status';
import ConfirmButton from '../../components/ConfirmButton';
import PagedState from '../../components/PagedState';
import { DataTable, FilterPagedGrid, FilterRail, FormNotice, formatDate, InlineAlert, PageHeader, StatusBadge, pagedMeta, pagedRows } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import useResponsivePageSize from '../../hooks/useResponsivePageSize';

export default function SubscriptionListPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const canAct = user?.accountStatus === 'active';
  const [searchParams] = useSearchParams();
  const status = searchParams.get('status') || '';
  const [page, setPage] = useState(1);
  const limit = useResponsivePageSize({
    fixedColumns: 1,
    itemHeight: 56,
    gap: 0,
    minRows: 6,
    maxRows: 15,
    min: 10,
    max: 50,
  });
  const [busyId, setBusyId] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});

  useEffect(() => { setPage(1); }, [status]);

  const loaders = useMemo(() => ({
    list: (params, { signal }) => subscriptions.mine(params, { signal }),
  }), []);
  const params = useMemo(() => ({
    list: { ...(status ? { status } : {}), limit, ...(page > 1 ? { page } : {}) },
  }), [status, page, limit]);
  const { sections, loadAll, retry } = useAsyncSections(loaders, params, { formatError: errorMessage });

  const rows = pagedRows(sections.list.data);
  const meta = pagedMeta(sections.list);

  const cancel = async (id) => {
    setMsg(''); setError(''); setErrors({});
    setBusyId(id);
    try {
      await subscriptions.cancel(id);
      setMsg(t('subscriptions.cancelled'));
      loadAll(true);
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe.id ? { [id]: fe.id } : fe);
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const statusHref = (value) => (value ? `/subscriptions/me?status=${encodeURIComponent(value)}` : '/subscriptions/me');

  const columns = [
    { key: 'tierId', label: t('subscriptions.tierId'), render: (row) => row.tierId },
    {
      key: 'status',
      label: t('subscriptions.status'),
      render: (row) => <StatusBadge tone={statusTone('subscription', row.status)}>{statusLabel(t, 'subscription', row.status)}</StatusBadge>,
    },
    { key: 'startDate', label: t('subscriptions.startDate'), render: (row) => formatDate(row.startDate, i18n.language) },
    { key: 'endDate', label: t('subscriptions.endDate'), render: (row) => formatDate(row.endDate, i18n.language) },
    {
      key: 'actions',
      label: t('common.actions'),
      render: (row) => (
        <>
          {canAct && row.status === 'active' && (
            <ConfirmButton
              message={`${t('subscriptions.cancelConfirm')} ${t('subscriptions.cancelInfo')}`}
              disabled={busyId === row.id}
              onClick={() => cancel(row.id)}
            >
              {busyId === row.id ? t('common.saving') : t('subscriptions.cancel')}
            </ConfirmButton>
          )}
          {errors[row.id] && <InlineAlert tone="error">{errors[row.id]}</InlineAlert>}
        </>
      ),
    },
  ];

  return (
    <FilterPagedGrid
      className="marketplace-layout"
      mainClassName="marketplace-main"
      header={(
        <PageHeader
          eyebrow={t('ux.account')}
          title={t('subscriptions.myTitle')}
          description={t('subscriptions.cancelInfo')}
        />
      )}
      rail={(
        <FilterRail
          title={t('subscriptions.status')}
          groups={[
            {
              key: 'status',
              items: STATUS_VALUES.subscriptionFilter.map((value) => ({
                key: value || 'all',
                label: value ? statusLabel(t, 'subscription', value) : t('common.all'),
                to: statusHref(value),
                active: status === value,
              })),
            },
          ]}
        />
      )}
      filters={(
        <>
          <FormNotice error={error} message={msg} />
        </>
      )}
      state={(
        <section className="card">
          <PagedState loading={sections.list.loading} error={sections.list.error} empty={!rows.length} onRetry={() => retry('list')} meta={meta} onPageChange={setPage}>
            <DataTable
              ariaLabel={t('subscriptions.myTitle')}
              columns={columns}
              rows={rows}
              rowKey="id"
            />
          </PagedState>
        </section>
      )}
    />
  );
}

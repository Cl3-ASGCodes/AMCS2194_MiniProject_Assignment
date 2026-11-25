import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { subscriptions } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import ConfirmButton from '../../components/ConfirmButton';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { DataTable, FilterPagedGrid, FilterRail, formatDate, InlineAlert, PageHeader, StatusBadge } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';

const STATUSES = ['', 'active', 'cancelled', 'expired', 'past_due'];

export default function SubscriptionListPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const canAct = user?.accountStatus === 'active';
  const [searchParams] = useSearchParams();
  const status = searchParams.get('status') || '';
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});

  useEffect(() => { setPage(1); }, [status]);

  const loaders = useMemo(() => ({
    list: (params, { signal }) => subscriptions.mine(params, { signal }),
  }), []);
  const params = useMemo(() => ({
    list: { ...(status ? { status } : {}), ...(page > 1 ? { page } : {}) },
  }), [status, page]);
  const { sections, loadAll, retry } = useAsyncSections(loaders, params, { formatError: errorMessage });

  const rows = Array.isArray(sections.list.data) ? sections.list.data : (sections.list.data?.data || []);
  const meta = sections.list.meta ?? sections.list.data?.meta ?? null;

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

  const statusLabel = (value) => {
    if (value === 'active') return t('subscriptions.active');
    if (value === 'cancelled') return t('subscriptions.cancelled');
    if (value === 'expired') return t('subscriptions.expired');
    if (value === 'past_due') return t('subscriptions.pastDue');
    if (value === 'inactive') return t('ux.statusInactive');
    if (value === 'pending') return t('ux.statusPending');
    return value;
  };

  const statusTone = (value) => {
    if (value === 'active') return 'success';
    if (value === 'cancelled') return 'neutral';
    if (value === 'expired') return 'warning';
    if (value === 'past_due') return 'error';
    return 'neutral';
  };

  const statusHref = (value) => (value ? `/subscriptions/me?status=${encodeURIComponent(value)}` : '/subscriptions/me');

  const columns = [
    { key: 'tierId', label: t('subscriptions.tierId'), render: (row) => row.tierId },
    {
      key: 'status',
      label: t('subscriptions.status'),
      render: (row) => <StatusBadge tone={statusTone(row.status)}>{statusLabel(row.status)}</StatusBadge>,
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
              items: STATUSES.map((value) => ({
                key: value || 'all',
                label: value ? statusLabel(value) : t('common.all'),
                to: statusHref(value),
                active: status === value,
              })),
            },
          ]}
        />
      )}
      filters={(
        <>
          {error && <InlineAlert tone="error">{error}</InlineAlert>}
          {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
        </>
      )}
      state={(
        <section className="card">
          <PageState loading={sections.list.loading} error={sections.list.error} empty={!rows.length} onRetry={() => retry('list')}>
            <DataTable
              ariaLabel={t('subscriptions.myTitle')}
              columns={columns}
              rows={rows}
              rowKey="id"
            />
            <Pagination meta={meta} onChange={(next) => setPage(next.page)} />
          </PageState>
        </section>
      )}
    />
  );
}

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { subscriptions } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { formatDate, InlineAlert, PageHeader, StatusBadge } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';

export default function SubscriptionListPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const canAct = user?.accountStatus === 'active';
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});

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

  return (
    <>
      <PageHeader
        eyebrow={t('ux.account')}
        title={t('subscriptions.myTitle')}
        description={t('subscriptions.cancelInfo')}
      />
      <section className="card">
        <Field as="select" label={t('subscriptions.status')} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">{t('common.all')}</option>
          <option value="active">{t('subscriptions.active')}</option>
          <option value="cancelled">{t('subscriptions.cancelled')}</option>
          <option value="expired">{t('subscriptions.expired')}</option>
          <option value="past_due">{t('subscriptions.pastDue')}</option>
        </Field>
        {error && <InlineAlert tone="error">{error}</InlineAlert>}
        {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
      </section>

      <section className="card">
        <PageState loading={sections.list.loading} error={sections.list.error} empty={!rows.length} onRetry={() => retry('list')}>
          <div className="table-wrap">
            <table className="data-table responsive-table">
              <thead>
                <tr>
                  <th>{t('subscriptions.tierId')}</th>
                  <th>{t('subscriptions.status')}</th>
                  <th>{t('subscriptions.startDate')}</th>
                  <th>{t('subscriptions.endDate')}</th>
                  <th>{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td data-label={t('subscriptions.tierId')}>{row.tierId}</td>
                    <td data-label={t('subscriptions.status')}><StatusBadge tone={statusTone(row.status)}>{statusLabel(row.status)}</StatusBadge></td>
                    <td data-label={t('subscriptions.startDate')}>{formatDate(row.startDate, i18n.language)}</td>
                    <td data-label={t('subscriptions.endDate')}>{formatDate(row.endDate, i18n.language)}</td>
                    <td data-label={t('common.actions')}>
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={meta} onChange={(next) => setPage(next.page)} />
        </PageState>
      </section>
    </>
  );
}

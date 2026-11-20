import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { subscriptions } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { formatDate, InlineAlert, PageHeader, StatusBadge } from '../../components/ui';

export default function SubscriptionListPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const canAct = user?.accountStatus === 'active';
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    const params = { ...(status ? { status } : {}), ...(page > 1 ? { page } : {}) };
    try {
      const data = await subscriptions.mine(params);
      setRows(data.data || []);
      setMeta(data.meta || null);
    } catch (err) {
      setRows([]); setMeta(null); setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [status, page]);

  useEffect(() => { load(); }, [load]);

  const cancel = async (id) => {
    setMsg(''); setError(''); setErrors({});
    setBusyId(id);
    try {
      await subscriptions.cancel(id);
      setMsg(t('subscriptions.cancelled'));
      load();
    } catch (err) {
      setErrors(fieldErrors(err));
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
        <PageState loading={loading} error={loadError} empty={!rows.length} onRetry={load}>
          <div className="table-wrap">
            <table>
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
                    <td>{row.tierId}</td>
                    <td><StatusBadge tone={statusTone(row.status)}>{statusLabel(row.status)}</StatusBadge></td>
                    <td>{formatDate(row.startDate, i18n.language)}</td>
                    <td>{formatDate(row.endDate, i18n.language)}</td>
                    <td>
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

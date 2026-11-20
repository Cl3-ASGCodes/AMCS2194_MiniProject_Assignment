import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { subscriptions } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';

export default function SubscriptionListPage() {
  const { t } = useTranslation();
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
    return value;
  };

  return (
    <>
      <div className="card">
        <h1>{t('subscriptions.myTitle')}</h1>
        <Field as="select" label={t('subscriptions.status')} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">{t('common.all')}</option>
          <option value="active">{t('subscriptions.active')}</option>
          <option value="cancelled">{t('subscriptions.cancelled')}</option>
          <option value="expired">{t('subscriptions.expired')}</option>
          <option value="past_due">{t('subscriptions.pastDue')}</option>
        </Field>
        <p className="muted">{t('subscriptions.cancelInfo')}</p>
        {error && <p className="err">{error}</p>}
        {msg && <p className="ok">{msg}</p>}
      </div>

      <div className="card">
        <PageState loading={loading} error={loadError} empty={!rows.length} onRetry={load}>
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
                  <td><span className="pill">{statusLabel(row.status)}</span></td>
                  <td>{row.startDate}</td>
                  <td>{row.endDate}</td>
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
                    {errors[row.id] && <small className="err">{errors[row.id]}</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination meta={meta} onChange={(next) => setPage(next.page)} />
        </PageState>
      </div>
    </>
  );
}

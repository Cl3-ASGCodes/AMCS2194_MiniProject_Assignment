import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorCode, errorMessage, fieldErrors } from '../../api/client';
import { tiers } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { InlineAlert, Money, PageHeader, StatusBadge } from '../../components/ui';

const CURRENCIES = ['MYR', 'USD', 'SGD', 'JPY', 'EUR'];
const emptyForm = { tierName: '', price: '', benefits: '', billingCycle: 'monthly', currency: 'MYR' };

export default function CreatorTierManagePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const userId = user?.id;
  const canAct = user?.accountStatus === 'active';
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState({ ...emptyForm });
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});

  const load = useCallback(async () => {
    if (!userId) {
      setRows([]); setMeta(null); setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    const params = { creator_id: userId, ...(page > 1 ? { page } : {}) };
    try {
      const data = await tiers.list(params);
      setRows(data.data || []);
      setMeta(data.meta || null);
    } catch (err) {
      setRows([]); setMeta(null); setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [userId, page]);

  useEffect(() => { load(); }, [load]);

  const clearMessages = () => { setMsg(''); setError(''); setErrors({}); };

  const startEdit = (tier) => {
    clearMessages();
    setEditingId(tier.id);
    setForm({
      tierName: tier.tierName || '',
      price: tier.price == null ? '' : String(tier.price),
      benefits: tier.benefits || '',
      billingCycle: tier.billingCycle || 'monthly',
      currency: tier.currency || 'MYR',
    });
  };

  const cancelEdit = () => {
    clearMessages();
    setEditingId(null);
    setForm({ ...emptyForm });
  };

  const submit = async (e) => {
    e.preventDefault();
    clearMessages();
    if (!canAct) return;
    const body = {
      tierName: form.tierName,
      price: Number(form.price),
      billingCycle: form.billingCycle,
      currency: form.currency,
    };
    if (editingId) body.benefits = form.benefits || null;
    else if (form.benefits) body.benefits = form.benefits;
    setBusy(true);
    try {
      if (editingId) {
        await tiers.update(editingId, body);
        setMsg(t('tiers.updated'));
      } else {
        await tiers.create(body);
        setMsg(t('tiers.created'));
      }
      setEditingId(null);
      setForm({ ...emptyForm });
      load();
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id) => {
    clearMessages();
    setBusyId(id);
    try {
      await tiers.remove(id);
      setMsg(t('tiers.deleted'));
      load();
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorCode(err) === 'CONFLICT' ? t('tiers.cannotDelete') : errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow={t('ux.manage')}
        title={t('tiers.manageTitle')}
        description={t('ux.creatorFeeText')}
      />
      {canAct && (
        <form className="card" onSubmit={submit}>
          <p className="eyebrow">{editingId ? t('tiers.edit') : t('tiers.create')}</p>
          <Field label={t('tiers.tierName')} value={form.tierName} maxLength={100} required onChange={(e) => setForm({ ...form, tierName: e.target.value })} error={errors.tierName} />
          <Field label={t('tiers.price')} type="number" min="0" step="0.01" value={form.price} required onChange={(e) => setForm({ ...form, price: e.target.value })} error={errors.price} />
          <Field as="textarea" rows={3} label={t('tiers.benefits')} value={form.benefits} maxLength={5000} onChange={(e) => setForm({ ...form, benefits: e.target.value })} error={errors.benefits} />
          <Field as="select" label={t('tiers.billingCycle')} value={form.billingCycle} onChange={(e) => setForm({ ...form, billingCycle: e.target.value })} error={errors.billingCycle}>
            <option value="monthly">{t('tiers.monthly')}</option>
            <option value="yearly">{t('tiers.yearly')}</option>
          </Field>
          <Field as="select" label={t('common.currency')} value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} error={errors.currency}>
            {CURRENCIES.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
          </Field>
          {error && <InlineAlert tone="error">{error}</InlineAlert>}
          {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
          <button type="submit" disabled={busy}>{busy ? t('common.saving') : editingId ? t('common.save') : t('tiers.create')}</button>
          {editingId && <button type="button" className="ghost" onClick={cancelEdit}>{t('common.cancel')}</button>}
        </form>
      )}

      <section className="card">
        <PageState loading={loading} error={loadError} empty={!rows.length} onRetry={load}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t('tiers.tierName')}</th>
                  <th>{t('tiers.billingCycle')}</th>
                  <th>{t('tiers.price')}</th>
                  <th>{t('tiers.benefits')}</th>
                  <th>{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((tier) => (
                  <tr key={tier.id}>
                    <td>{tier.tierName}</td>
                    <td><StatusBadge tone="info">{t(tier.billingCycle === 'yearly' ? 'tiers.yearly' : 'tiers.monthly')}</StatusBadge></td>
                    <td><Money value={tier.price} currency="MYR" /></td>
                    <td>{tier.benefits}</td>
                    <td>
                      {canAct && (
                        <>
                          <button type="button" className="ghost" onClick={() => startEdit(tier)}>{t('common.edit')}</button>{' '}
                          <ConfirmButton message={t('common.confirmDelete')} disabled={busyId === tier.id} onClick={() => remove(tier.id)}>
                            {busyId === tier.id ? t('common.saving') : t('tiers.delete')}
                          </ConfirmButton>
                        </>
                      )}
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

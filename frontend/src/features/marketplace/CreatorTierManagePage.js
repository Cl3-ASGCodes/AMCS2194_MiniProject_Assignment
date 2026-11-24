import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorCode, errorMessage, fieldErrors } from '../../api/client';
import { tiers } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import CurrencySelect from '../../components/CurrencySelect';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { useToast } from '../../components/Toast';
import { ConfirmDialog, InlineAlert, Money, PageHeader, StatusBadge, TierCard } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';

const emptyForm = { tierName: '', price: '', benefits: '', billingCycle: 'monthly', currency: 'MYR' };

export default function CreatorTierManagePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { notify } = useToast();
  const userId = user?.id;
  const canAct = user?.accountStatus === 'active';
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ ...emptyForm });
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loaders = useMemo(() => ({
    list: async (params, { signal }) => {
      if (!params?.userId) return { data: [], meta: null };
      return tiers.list(params.query, { signal });
    },
  }), []);
  const params = useMemo(() => ({
    list: { userId, query: { creator_id: userId, ...(page > 1 ? { page } : {}) } },
  }), [userId, page]);
  const { sections, retry, loadAll } = useAsyncSections(loaders, params, { formatError: errorMessage });

  const rows = Array.isArray(sections.list.data) ? sections.list.data : (sections.list.data?.data || []);
  const meta = sections.list.meta ?? sections.list.data?.meta ?? null;
  const previewTier = useMemo(() => ({
    tierName: form.tierName || t('tiers.tierName'),
    price: form.price || 0,
    benefits: form.benefits || t('tiers.benefits'),
    billingCycle: form.billingCycle,
    currency: form.currency,
  }), [form, t]);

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
      let successMessage;
      if (editingId) {
        await tiers.update(editingId, body);
        successMessage = t('tiers.updated');
      } else {
        await tiers.create(body);
        successMessage = t('tiers.created');
      }
      setMsg(successMessage);
      notify(successMessage, 'success');
      setEditingId(null);
      setForm({ ...emptyForm });
      loadAll(true);
    } catch (err) {
      const message = errorMessage(err);
      setErrors(fieldErrors(err));
      setError(message);
      notify(message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const target = deleteTarget;
    if (!target) return;
    clearMessages();
    setBusyId(target.id);
    try {
      await tiers.remove(target.id);
      const successMessage = t('tiers.deleted');
      setMsg(successMessage);
      notify(successMessage, 'success');
      setDeleteTarget(null);
      loadAll(true);
    } catch (err) {
      const message = errorCode(err) === 'CONFLICT' ? t('tiers.cannotDelete') : errorMessage(err);
      setErrors(fieldErrors(err));
      setError(message);
      notify(message, 'error');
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
      <div className="tier-manager-layout">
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
            <CurrencySelect label={t('common.currency')} value={form.currency} onChange={(currency) => setForm((prev) => ({ ...prev, currency }))} error={errors.currency} />
            {error && <InlineAlert tone="error">{error}</InlineAlert>}
            {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
            <button type="submit" disabled={busy}>{busy ? t('common.saving') : editingId ? t('common.save') : t('tiers.create')}</button>
            {editingId && <button type="button" className="ghost" onClick={cancelEdit}>{t('common.cancel')}</button>}
          </form>
        )}
        <section className="card">
          <p className="eyebrow">{t('tiers.preview')}</p>
          <TierCard
            tier={previewTier}
            preview
            cycleLabel={t(form.billingCycle === 'yearly' ? 'tiers.yearly' : 'tiers.monthly')}
            benefitsLabel={t('tiers.benefits')}
          />
        </section>
      </div>

      <section className="card">
        <PageState loading={sections.list.loading} error={sections.list.error} empty={!rows.length} onRetry={() => retry('list')}>
          <div className="table-wrap">
            <table className="data-table responsive-table">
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
                    <td data-label={t('tiers.tierName')}>{tier.tierName}</td>
                    <td data-label={t('tiers.billingCycle')}><StatusBadge tone="info">{t(tier.billingCycle === 'yearly' ? 'tiers.yearly' : 'tiers.monthly')}</StatusBadge></td>
                    <td data-label={t('tiers.price')}><Money value={tier.price} currency={tier.currency || 'MYR'} /></td>
                    <td data-label={t('tiers.benefits')}>{tier.benefits}</td>
                    <td data-label={t('common.actions')}>
                      {canAct && (
                        <>
                          <button type="button" className="ghost" onClick={() => startEdit(tier)}>{t('common.edit')}</button>{' '}
                          <button type="button" className="danger-btn" disabled={busyId === tier.id} onClick={() => setDeleteTarget(tier)}>
                            {busyId === tier.id ? t('common.saving') : t('tiers.delete')}
                          </button>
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
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={remove}
        title={t('tiers.delete')}
        message={t('common.confirmDelete')}
        confirmLabel={t('tiers.delete')}
        tone="error"
        busy={busyId === deleteTarget?.id}
      />
    </>
  );
}

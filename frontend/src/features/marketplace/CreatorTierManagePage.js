import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorCode, errorMessage, fieldErrors } from '../../api/client';
import { tiers } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import CurrencySelect from '../../components/CurrencySelect';
import { ArrowSubmit, ClearableInput } from '../../components/InlineSearch';
import Field from '../../components/Field';
import PagedState from '../../components/PagedState';
import { useToast } from '../../components/Toast';
import { ConfirmDialog, DataTable, EntityForm, FilterPagedTable, FormNotice, Money, PageHeader, StatusBadge, TierCard, pagedMeta, pagedRows } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import BecomeCreatorPrompt from '../creator/BecomeCreatorPrompt';
import useResponsivePageSize from '../../hooks/useResponsivePageSize';

const emptyForm = { tierName: '', price: '', benefits: '', billingCycle: 'monthly', currency: 'MYR' };

export default function CreatorTierManagePage({ embedded = false, onChanged }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { notify } = useToast();
  const userId = user?.id;
  const canAct = user?.accountStatus === 'active';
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
    list: { userId, query: { creator_id: userId, limit, ...(page > 1 ? { page } : {}) } },
  }), [userId, page, limit]);
  const { sections, retry, loadAll } = useAsyncSections(loaders, params, { formatError: errorMessage });

  const rows = pagedRows(sections.list.data);
  const meta = pagedMeta(sections.list);
  const previewTier = useMemo(() => ({
    tierName: form.tierName || t('tiers.tierName'),
    price: form.price || 0,
    benefits: form.benefits || t('tiers.benefits'),
    billingCycle: form.billingCycle,
    currency: form.currency,
  }), [form, t]);

  const clearMessages = () => { setMsg(''); setError(''); setErrors({}); };
  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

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
      if (onChanged) onChanged();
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
      if (onChanged) onChanged();
    } catch (err) {
      const message = errorCode(err) === 'CONFLICT' ? t('tiers.cannotDelete') : errorMessage(err);
      setErrors(fieldErrors(err));
      setError(message);
      notify(message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const columns = [
    { key: 'tierName', label: t('tiers.tierName'), render: (tier) => tier.tierName },
    {
      key: 'billingCycle',
      label: t('tiers.billingCycle'),
      render: (tier) => <StatusBadge tone="info">{t(tier.billingCycle === 'yearly' ? 'tiers.yearly' : 'tiers.monthly')}</StatusBadge>,
    },
    { key: 'price', label: t('tiers.price'), render: (tier) => <Money value={tier.price} currency={tier.currency || 'MYR'} /> },
    { key: 'benefits', label: t('tiers.benefits'), render: (tier) => tier.benefits },
    {
      key: 'actions',
      label: t('common.actions'),
      render: (tier) => (
        <>
          {canAct && (
            <>
              <button type="button" className="ghost" onClick={() => startEdit(tier)}>{t('common.edit')}</button>{' '}
              <button type="button" className="danger-btn" disabled={busyId === tier.id} onClick={() => setDeleteTarget(tier)}>
                {busyId === tier.id ? t('common.saving') : t('tiers.delete')}
              </button>
            </>
          )}
        </>
      ),
    },
  ];

  return (
    <>
      <BecomeCreatorPrompt />
    <FilterPagedTable
      header={embedded ? null : (
        <PageHeader
          eyebrow={t('ux.manage')}
          title={t('tiers.manageTitle')}
          description={t('ux.creatorFeeText')}
        />
      )}
      form={(
        <div className="tier-manager-layout">
          {canAct && (
            <EntityForm
              onSubmit={submit}
              error={error}
              busy={busy}
              actions={(
                <>
                  <ArrowSubmit className="block" label={busy ? t('common.saving') : editingId ? t('common.save') : t('tiers.create')} disabled={busy} />
                  {editingId && <button type="button" className="ghost" onClick={cancelEdit}>{t('common.cancel')}</button>}
                </>
              )}
            >
              <p className="eyebrow">{editingId ? t('tiers.edit') : t('tiers.create')}</p>
              <ClearableInput label={t('tiers.tierName')} value={form.tierName} maxLength={100} required onChange={(e) => setField('tierName', e.target.value)} onClear={() => setField('tierName', '')} error={errors.tierName} />
              <ClearableInput label={t('tiers.price')} type="number" min="0" step="0.01" value={form.price} required onChange={(e) => setField('price', e.target.value)} onClear={() => setField('price', '')} error={errors.price} />
              <ClearableInput as="textarea" rows={3} label={t('tiers.benefits')} value={form.benefits} maxLength={5000} onChange={(e) => setField('benefits', e.target.value)} onClear={() => setField('benefits', '')} error={errors.benefits} />
              <Field as="select" label={t('tiers.billingCycle')} value={form.billingCycle} onChange={(e) => setForm({ ...form, billingCycle: e.target.value })} error={errors.billingCycle}>
                <option value="monthly">{t('tiers.monthly')}</option>
                <option value="yearly">{t('tiers.yearly')}</option>
              </Field>
              <CurrencySelect label={t('common.currency')} value={form.currency} onChange={(currency) => setForm((prev) => ({ ...prev, currency }))} error={errors.currency} />
              <FormNotice message={msg} />
            </EntityForm>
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
      )}
      state={(
        <section className="card">
          <PagedState loading={sections.list.loading} error={sections.list.error} empty={!rows.length} onRetry={() => retry('list')} meta={meta} onPageChange={setPage}>
            <DataTable
              ariaLabel={t('tiers.manageTitle')}
              columns={columns}
              rows={rows}
              rowKey="id"
            />
          </PagedState>
        </section>
      )}
    >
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
    </FilterPagedTable>
    </>
  );
}

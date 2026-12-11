import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { items } from '../../api/modules';
import { hasRole, useAuth } from '../../auth/AuthContext';
import ConfirmButton from '../../components/ConfirmButton';
import { ArrowSubmit, ClearableInput } from '../../components/InlineSearch';
import Field from '../../components/Field';
import PagedState from '../../components/PagedState';
import { DataTable, EntityForm, FilterPagedTable, FormNotice, Money, PageHeader, StatusBadge, itemTypeLabel, pagedMeta, pagedRows } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import BecomeCreatorPrompt from '../creator/BecomeCreatorPrompt';
import useResponsivePageSize from '../../hooks/useResponsivePageSize';

const emptyForm = { itemName: '', description: '', price: '', itemType: 'other', mediaUrl: '' };

export default function CreatorItemManagePage({ embedded = false, onChanged }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const userId = user?.id;
  const isAdmin = hasRole(user, 'admin');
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

  const loaders = useMemo(() => ({
    list: async (params, { signal }) => {
      if (!params?.userId) return { data: [], meta: null };
      return items.list(params.query, { signal });
    },
  }), []);
  const params = useMemo(() => ({
    list: { userId, query: { ...(!isAdmin || embedded ? { creator_id: userId } : {}), limit, ...(page > 1 ? { page } : {}) } },
  }), [userId, isAdmin, embedded, page, limit]);
  const { sections, retry, loadAll } = useAsyncSections(loaders, params, { formatError: errorMessage });

  const rows = pagedRows(sections.list.data);
  const meta = pagedMeta(sections.list);

  const clearMessages = () => { setMsg(''); setError(''); setErrors({}); };
  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const startEdit = (item) => {
    clearMessages();
    setEditingId(item.id);
    setForm({
      itemName: item.itemName || '',
      description: item.description || '',
      price: item.price == null ? '' : String(item.price),
      itemType: item.itemType || 'other',
      mediaUrl: item.mediaUrl || '',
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
    const body = { itemName: form.itemName, price: Number(form.price), itemType: form.itemType };
    if (editingId) {
      body.description = form.description || null;
      body.mediaUrl = form.mediaUrl || null;
    } else {
      if (form.description) body.description = form.description;
      if (form.mediaUrl) body.mediaUrl = form.mediaUrl;
    }
    setBusy(true);
    try {
      if (editingId) {
        await items.update(editingId, body);
        setMsg(t('items.updated'));
      } else {
        await items.create(body);
        setMsg(t('items.created'));
      }
      setEditingId(null);
      setForm({ ...emptyForm });
      loadAll(true);
      if (onChanged) onChanged();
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
      await items.remove(id);
      setMsg(t('items.deleted'));
      loadAll(true);
      if (onChanged) onChanged();
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const columns = [
    { key: 'itemName', label: t('items.itemName'), render: (item) => item.itemName },
    { key: 'itemType', label: t('items.itemType'), render: (item) => <StatusBadge tone="info">{itemTypeLabel(t, item.itemType)}</StatusBadge> },
    { key: 'price', label: t('items.price'), render: (item) => <Money value={item.price} currency="MYR" /> },
    { key: 'creatorId', label: t('items.creatorId'), render: (item) => item.creatorId },
    {
      key: 'actions',
      label: t('common.actions'),
      render: (item) => (
        <>
          {canAct && (
            <>
              <button type="button" className="ghost" onClick={() => startEdit(item)}>{t('common.edit')}</button>{' '}
              <ConfirmButton message={t('common.confirmDelete')} disabled={busyId === item.id} onClick={() => remove(item.id)}>
                {busyId === item.id ? t('common.saving') : t('items.delete')}
              </ConfirmButton>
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
          title={t('items.manageTitle')}
          description={t('checkout.ownershipNote')}
        />
      )}
      form={canAct ? (
        <EntityForm
          className="creator-item-form"
          onSubmit={submit}
          error={error}
          busy={busy}
          actions={(
            <>
              <ArrowSubmit className="block" label={busy ? t('common.saving') : editingId ? t('common.save') : t('items.create')} disabled={busy} />
              {editingId && <button type="button" className="ghost" onClick={cancelEdit}>{t('common.cancel')}</button>}
            </>
          )}
        >
          <p className="eyebrow">{editingId ? t('items.edit') : t('items.create')}</p>
          <ClearableInput label={t('items.itemName')} value={form.itemName} maxLength={255} required onChange={(e) => setField('itemName', e.target.value)} onClear={() => setField('itemName', '')} error={errors.itemName} />
          <ClearableInput as="textarea" rows={3} label={t('items.description')} value={form.description} maxLength={5000} onChange={(e) => setField('description', e.target.value)} onClear={() => setField('description', '')} error={errors.description} />
          <ClearableInput label={t('items.price')} type="number" min="0" step="0.01" value={form.price} required onChange={(e) => setField('price', e.target.value)} onClear={() => setField('price', '')} error={errors.price} />
          <Field as="select" label={t('items.itemType')} value={form.itemType} onChange={(e) => setForm({ ...form, itemType: e.target.value })} error={errors.itemType}>
            <option value="commission">{t('items.commission')}</option>
            <option value="skin">{t('items.skin')}</option>
            <option value="tip">{t('items.tipType')}</option>
            <option value="other">{t('items.other')}</option>
          </Field>
          <ClearableInput label={t('items.mediaUrl')} value={form.mediaUrl} maxLength={2048} onChange={(e) => setField('mediaUrl', e.target.value)} onClear={() => setField('mediaUrl', '')} error={errors.mediaUrl} />
          <FormNotice message={msg} />
        </EntityForm>
      ) : null}
      state={(
        <section className="card">
          <PagedState loading={sections.list.loading} error={sections.list.error} empty={!rows.length} onRetry={() => retry('list')} meta={meta} onPageChange={setPage}>
            <DataTable
              ariaLabel={t('items.manageTitle')}
              columns={columns}
              rows={rows}
              rowKey="id"
            />
          </PagedState>
        </section>
      )}
    />
    </>
  );
}

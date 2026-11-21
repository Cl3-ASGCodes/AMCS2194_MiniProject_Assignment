import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { items } from '../../api/modules';
import { hasRole, useAuth } from '../../auth/AuthContext';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { InlineAlert, Money, PageHeader, StatusBadge } from '../../components/ui';

const emptyForm = { itemName: '', description: '', price: '', itemType: 'other', mediaUrl: '' };

export default function CreatorItemManagePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const userId = user?.id;
  const isAdmin = hasRole(user, 'admin');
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
    const params = { ...(!isAdmin ? { creator_id: userId } : {}), ...(page > 1 ? { page } : {}) };
    try {
      const data = await items.list(params);
      setRows(data.data || []);
      setMeta(data.meta || null);
    } catch (err) {
      setRows([]); setMeta(null); setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [userId, isAdmin, page]);

  useEffect(() => { load(); }, [load]);

  const clearMessages = () => { setMsg(''); setError(''); setErrors({}); };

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
      await items.remove(id);
      setMsg(t('items.deleted'));
      load();
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const typeLabel = (value) => {
    if (value === 'commission') return t('items.commission');
    if (value === 'skin') return t('items.skin');
    if (value === 'tip') return t('items.tipType');
    if (value === 'other') return t('items.other');
    return value;
  };

  return (
    <>
      <PageHeader
        eyebrow={t('ux.manage')}
        title={t('items.manageTitle')}
        description={t('checkout.ownershipNote')}
      />
      {canAct && (
        <form className="card" onSubmit={submit}>
          <p className="eyebrow">{editingId ? t('items.edit') : t('items.create')}</p>
          <Field label={t('items.itemName')} value={form.itemName} maxLength={255} required onChange={(e) => setForm({ ...form, itemName: e.target.value })} error={errors.itemName} />
          <Field as="textarea" rows={3} label={t('items.description')} value={form.description} maxLength={5000} onChange={(e) => setForm({ ...form, description: e.target.value })} error={errors.description} />
          <Field label={t('items.price')} type="number" min="0" step="0.01" value={form.price} required onChange={(e) => setForm({ ...form, price: e.target.value })} error={errors.price} />
          <Field as="select" label={t('items.itemType')} value={form.itemType} onChange={(e) => setForm({ ...form, itemType: e.target.value })} error={errors.itemType}>
            <option value="commission">{t('items.commission')}</option>
            <option value="skin">{t('items.skin')}</option>
            <option value="tip">{t('items.tipType')}</option>
            <option value="other">{t('items.other')}</option>
          </Field>
          <Field label={t('items.mediaUrl')} value={form.mediaUrl} maxLength={500} onChange={(e) => setForm({ ...form, mediaUrl: e.target.value })} error={errors.mediaUrl} />
          {error && <InlineAlert tone="error">{error}</InlineAlert>}
          {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
          <button type="submit" disabled={busy}>{busy ? t('common.saving') : editingId ? t('common.save') : t('items.create')}</button>
          {editingId && <button type="button" className="ghost" onClick={cancelEdit}>{t('common.cancel')}</button>}
        </form>
      )}

      <section className="card">
        <PageState loading={loading} error={loadError} empty={!rows.length} onRetry={load}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t('items.itemName')}</th>
                  <th>{t('items.itemType')}</th>
                  <th>{t('items.price')}</th>
                  <th>{t('items.creatorId')}</th>
                  <th>{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((item) => (
                  <tr key={item.id}>
                    <td>{item.itemName}</td>
                    <td><StatusBadge tone="info">{typeLabel(item.itemType)}</StatusBadge></td>
                    <td><Money value={item.price} currency="MYR" /></td>
                    <td>{item.creatorId}</td>
                    <td>
                      {canAct && (
                        <>
                          <button type="button" className="ghost" onClick={() => startEdit(item)}>{t('common.edit')}</button>{' '}
                          <ConfirmButton message={t('common.confirmDelete')} disabled={busyId === item.id} onClick={() => remove(item.id)}>
                            {busyId === item.id ? t('common.saving') : t('items.delete')}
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

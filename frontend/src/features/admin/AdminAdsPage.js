import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { admin } from '../../api/modules';
import { errorMessage, fieldErrors } from '../../api/client';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';

const STATUSES = ['draft', 'active', 'paused', 'ended'];
const STATUS_KEYS = {
  draft: 'admin.draft',
  active: 'admin.statusActive',
  paused: 'admin.paused',
  ended: 'admin.ended',
};
const BLANK = {
  adTitle: '',
  adContent: '',
  mediaUrl: '',
  targetAudience: '',
  frequency: 1,
  status: 'draft',
  startDate: '',
  endDate: '',
};

const toInputDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

const displayDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
};

export default function AdminAdsPage() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ data: [], meta: null });
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [form, setForm] = useState(BLANK);
  const [editingId, setEditingId] = useState(null);
  const [fields, setFields] = useState({});
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setListError('');
    try {
      const res = await admin.listAds({ status: filter || undefined, page, limit: 20 });
      setResult({ data: res?.data || [], meta: res?.meta || null });
    } catch (err) {
      setListError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filter, page]);

  useEffect(() => { load(); }, [load]);

  const statusLabel = (status) => t(STATUS_KEYS[status] || 'common.status');
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const clearForm = () => {
    setEditingId(null);
    setForm(BLANK);
    setFields({});
  };

  const edit = (ad) => {
    setError('');
    setMsg('');
    setFields({});
    setEditingId(ad.id);
    setForm({
      adTitle: ad.adTitle || '',
      adContent: ad.adContent || '',
      mediaUrl: ad.mediaUrl || '',
      targetAudience: ad.targetAudience || '',
      frequency: ad.frequency ?? 1,
      status: ad.status || 'draft',
      startDate: toInputDate(ad.startDate),
      endDate: toInputDate(ad.endDate),
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setMsg('');
    setFields({});

    if (form.startDate && form.endDate && Date.parse(form.endDate) <= Date.parse(form.startDate)) {
      setError(t('admin.invalidDates'));
      return;
    }

    const body = {
      adTitle: form.adTitle,
      adContent: form.adContent,
      mediaUrl: form.mediaUrl,
      targetAudience: form.targetAudience,
      frequency: Number(form.frequency),
      status: form.status,
    };
    if (form.startDate) body.startDate = new Date(form.startDate).toISOString();
    else if (editingId) body.startDate = null;
    if (form.endDate) body.endDate = new Date(form.endDate).toISOString();
    else if (editingId) body.endDate = null;

    setBusy(true);
    try {
      if (editingId) {
        await admin.updateAd(editingId, body);
        setMsg(t('admin.updated'));
      } else {
        await admin.createAd(body);
        setMsg(t('admin.created'));
      }
      clearForm();
      await load();
    } catch (err) {
      setError(errorMessage(err));
      setFields(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id) => {
    setError('');
    setMsg('');
    setFields({});
    setBusy(true);
    try {
      await admin.removeAd(id);
      setMsg(t('admin.deleted'));
      if (editingId === id) clearForm();
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="card">
        <h1>{t('admin.adsTitle')}</h1>
        <Field
          as="select"
          label={t('admin.status')}
          value={filter}
          disabled={loading || busy}
          onChange={(event) => { setFilter(event.target.value); setPage(1); }}
        >
          <option value="">{t('admin.allStatuses')}</option>
          {STATUSES.map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}
        </Field>
        <PageState loading={loading} error={listError} onRetry={load} empty={!result.data.length} emptyText={t('common.empty')}>
          <div>
            {result.data.map((ad) => (
              <div className="item" key={ad.id}>
                <div>
                  <strong>{ad.adTitle}</strong>
                  <span className={`pill${ad.status === 'active' ? ' ready' : ''}`}>{statusLabel(ad.status)}</span>
                </div>
                {ad.adContent && <div>{ad.adContent}</div>}
                {ad.mediaUrl && <a href={ad.mediaUrl} target="_blank" rel="noreferrer">{ad.mediaUrl}</a>}
                <div className="muted">{t('admin.targetAudience')}: {ad.targetAudience} · {t('admin.frequency')}: {ad.frequency}</div>
                <div className="muted">{t('admin.startDate')}: {displayDate(ad.startDate)} · {t('admin.endDate')}: {displayDate(ad.endDate)}</div>
                <button type="button" className="ghost" disabled={busy} onClick={() => edit(ad)}>{t('common.edit')}</button>
                <ConfirmButton onClick={() => remove(ad.id)} message={t('admin.confirmDelete')} disabled={busy}>{t('admin.deleteAd')}</ConfirmButton>
              </div>
            ))}
            <Pagination meta={result.meta} onChange={({ page: next }) => setPage(next)} />
          </div>
        </PageState>
      </div>
      <form className="card" onSubmit={submit}>
        <h2>{editingId ? t('admin.editAd') : t('admin.createAd')}</h2>
        <Field label={t('admin.adTitle')} value={form.adTitle} onChange={set('adTitle')} error={fields.adTitle} required maxLength={255} />
        <Field as="textarea" rows={3} label={t('admin.adContent')} value={form.adContent} onChange={set('adContent')} error={fields.adContent} maxLength={5000} />
        <Field label={t('admin.mediaUrl')} value={form.mediaUrl} onChange={set('mediaUrl')} error={fields.mediaUrl} maxLength={500} />
        <Field label={t('admin.targetAudience')} value={form.targetAudience} onChange={set('targetAudience')} error={fields.targetAudience} maxLength={255} />
        <Field label={t('admin.frequency')} type="number" min={1} max={100} value={form.frequency} onChange={set('frequency')} error={fields.frequency} required />
        <Field as="select" label={t('admin.status')} value={form.status} onChange={set('status')} error={fields.status}>
          {STATUSES.map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}
        </Field>
        <Field label={t('admin.startDate')} type="datetime-local" value={form.startDate} onChange={set('startDate')} error={fields.startDate} />
        <Field label={t('admin.endDate')} type="datetime-local" value={form.endDate} onChange={set('endDate')} error={fields.endDate} />
        {error && <p className="err">{error}</p>}
        {msg && <p className="ok">{msg}</p>}
        <button disabled={busy}>{busy ? t('common.saving') : t('common.save')}</button>
        {editingId && <button type="button" className="ghost" disabled={busy} onClick={() => { clearForm(); setError(''); setMsg(''); }}>{t('common.cancel')}</button>}
      </form>
    </>
  );
}

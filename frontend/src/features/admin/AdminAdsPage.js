import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { admin } from '../../api/modules';
import { errorMessage, fieldErrors } from '../../api/client';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { ChipFilter, InlineAlert, LimitedText, PageHeader, StatusBadge, formatDate } from '../../components/ui';

const STATUSES = ['draft', 'active', 'paused', 'ended'];
const STATUS_KEYS = {
  draft: 'admin.draft',
  active: 'admin.statusActive',
  paused: 'admin.paused',
  ended: 'admin.ended',
};
const STATUS_TONES = {
  draft: 'neutral',
  active: 'success',
  paused: 'warning',
  ended: 'info',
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

export default function AdminAdsPage() {
  const { t, i18n } = useTranslation();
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
  const statusTone = (status) => STATUS_TONES[status] || 'neutral';
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const clearForm = () => {
    setEditingId(null);
    setForm(BLANK);
    setFields({});
  };

  const edit = async (ad) => {
    setError('');
    setMsg('');
    setFields({});
    setEditingId(ad.id);
    setBusy(true);
    try {
      const result = await admin.getAd(ad.id);
      const detail = result?.data || result;
      setForm({
        adTitle: detail.adTitle || '',
        adContent: detail.adContent || '',
        mediaUrl: detail.mediaUrl || '',
        targetAudience: detail.targetAudience || '',
        frequency: detail.frequency ?? 1,
        status: detail.status || 'draft',
        startDate: toInputDate(detail.startDate),
        endDate: toInputDate(detail.endDate),
      });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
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
      <PageHeader eyebrow={t('ux.manage')} title={t('admin.adsTitle')} />
      <div className="card">
        <div className="filter-grid">
          <div>
            <p className="muted">{t('admin.status')}</p>
            <ChipFilter
              label={t('admin.status')}
              value={filter}
              onChange={(next) => { if (loading || busy) return; setFilter(next); setPage(1); }}
              options={[
                { value: '', label: t('admin.allStatuses') },
                ...STATUSES.map((status) => ({ value: status, label: statusLabel(status) })),
              ]}
            />
          </div>
        </div>
        <PageState loading={loading} error={listError} onRetry={load} empty={!result.data.length} emptyText={t('common.empty')}>
          <>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t('admin.adTitle')}</th>
                    <th>{t('admin.status')}</th>
                    <th>{t('admin.adContent')}</th>
                    <th>{t('admin.mediaUrl')}</th>
                    <th>{t('admin.targetAudience')}</th>
                    <th>{t('admin.frequency')}</th>
                    <th>{t('admin.startDate')} / {t('admin.endDate')}</th>
                    <th>{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {result.data.map((ad) => (
                    <tr key={ad.id}>
                      <td><strong><LimitedText>{ad.adTitle}</LimitedText></strong></td>
                      <td><StatusBadge tone={statusTone(ad.status)}>{statusLabel(ad.status)}</StatusBadge></td>
                      <td><div className="clamp-two wrap-anywhere" title={typeof ad.adContent === 'string' ? ad.adContent : undefined}>{ad.adContent}</div></td>
                      <td>{ad.mediaUrl && <a href={ad.mediaUrl} target="_blank" rel="noreferrer"><LimitedText title={ad.mediaUrl}>{ad.mediaUrl}</LimitedText></a>}</td>
                      <td><div className="clamp-two wrap-anywhere" title={typeof ad.targetAudience === 'string' ? ad.targetAudience : undefined}>{ad.targetAudience}</div></td>
                      <td>{ad.frequency}</td>
                      <td className="muted">{formatDate(ad.startDate, i18n.language)} / {formatDate(ad.endDate, i18n.language)}</td>
                      <td>
                        <div className="status-line">
                          <button type="button" className="ghost" disabled={busy} onClick={() => edit(ad)}>{t('common.edit')}</button>
                          <ConfirmButton onClick={() => remove(ad.id)} message={t('admin.confirmDelete')} disabled={busy}>{t('admin.deleteAd')}</ConfirmButton>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={result.meta} onChange={({ page: next }) => setPage(next)} />
          </>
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
        {error && <InlineAlert tone="error">{error}</InlineAlert>}
        {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
        <button disabled={busy}>{busy ? t('common.saving') : t('common.save')}</button>
        {editingId && <button type="button" className="ghost" disabled={busy} onClick={() => { clearForm(); setError(''); setMsg(''); }}>{t('common.cancel')}</button>}
      </form>
    </>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { admin } from '../../api/modules';
import { errorMessage, fieldErrors } from '../../api/client';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { useToast } from '../../components/Toast';
import { ChipFilter, ConfirmDialog, InlineAlert, LimitedText, Modal, PageHeader, StatusBadge, formatDate } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';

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

const rowsOf = (value) => (Array.isArray(value) ? value : Array.isArray(value?.data) ? value.data : []);

export default function AdminAdsPage() {
  const { t, i18n } = useTranslation();
  const { notify } = useToast();
  const [filter, setFilter] = useState('');
  const [query, setQuery] = useState('');
  const [audience, setAudience] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState('startDate');
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(BLANK);
  const [fields, setFields] = useState({});
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [previewAd, setPreviewAd] = useState(null);

  const detailLoader = useCallback((id, options) => (id == null ? null : admin.getAd(id, options)), []);

  const { sections: listSections, loadSection: reloadList, retry: retryList } = useAsyncSections(
    { list: admin.listAds },
    {
      status: filter || undefined,
      q: query || undefined,
      targetAudience: audience || undefined,
      from: from || undefined,
      to: to || undefined,
      sort,
      page,
      limit: 20,
    },
    { formatError: (err) => errorMessage(err) },
  );
  const { sections: detailSections } = useAsyncSections(
    { detail: detailLoader },
    detailId,
    { formatError: (err) => errorMessage(err) },
  );

  const ads = rowsOf(listSections.list.data);
  const detailLoading = detailSections.detail.loading;

  useEffect(() => {
    if (editingId == null || detailLoading) return;
    const detail = detailSections.detail.data;
    if (!detail || typeof detail !== 'object') return;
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
  }, [editingId, detailLoading, detailSections.detail.data]);

  const statusLabel = (value) => t(STATUS_KEYS[value] || 'common.status');
  const statusTone = (value) => STATUS_TONES[value] || 'neutral';
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const renderPreview = (ad) => (
    <div className="ad-preview sponsor-card">
      <div className="status-line">
        <strong className="wrap-anywhere">{ad.adTitle || t('admin.adTitle')}</strong>
        <StatusBadge tone={statusTone(ad.status)}>{statusLabel(ad.status)}</StatusBadge>
      </div>
      <p className="clamp-three wrap-anywhere">{ad.adContent || t('common.empty')}</p>
      {ad.mediaUrl && <a href={ad.mediaUrl} target="_blank" rel="noreferrer"><LimitedText title={ad.mediaUrl}>{ad.mediaUrl}</LimitedText></a>}
      <div className="ad-preview-meta">
        <span>{t('admin.targetAudience')}: {ad.targetAudience || '-'}</span>
        <span>{t('admin.frequency')}: {ad.frequency || 1}</span>
        <span>{t('admin.startDate')}: {formatDate(ad.startDate, i18n.language) || '-'}</span>
        <span>{t('admin.endDate')}: {formatDate(ad.endDate, i18n.language) || '-'}</span>
      </div>
    </div>
  );

  const resetFilters = () => {
    setFilter('');
    setQuery('');
    setAudience('');
    setFrom('');
    setTo('');
    setSort('startDate');
    setPage(1);
  };

  const clearForm = () => {
    setEditingId(null);
    setDetailId(null);
    setForm(BLANK);
    setFields({});
  };

  const edit = (ad) => {
    setError('');
    setMsg('');
    setFields({});
    setEditingId(ad.id);
    setDetailId(ad.id);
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

    setSubmitting(true);
    try {
      if (editingId) {
        await admin.updateAd(editingId, body);
        setMsg(t('admin.updated'));
        notify(t('admin.updated'), 'success');
      } else {
        await admin.createAd(body);
        setMsg(t('admin.created'));
        notify(t('admin.created'), 'success');
      }
      clearForm();
      await reloadList('list', true);
    } catch (err) {
      setError(errorMessage(err));
      setFields(fieldErrors(err));
      notify(errorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const remove = async (id) => {
    setError('');
    setMsg('');
    setFields({});
    setDeletingId(id);
    try {
      await admin.removeAd(id);
      setMsg(t('admin.deleted'));
      notify(t('admin.deleted'), 'success');
      if (editingId === id) clearForm();
      await reloadList('list', true);
    } catch (err) {
      setError(errorMessage(err));
      notify(errorMessage(err), 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const rowBusy = (ad) => (editingId === ad.id && detailLoading) || deletingId === ad.id;

  return (
    <>
      <PageHeader eyebrow={t('ux.manage')} title={t('admin.adsTitle')} />
      <div className="card">
        <div className="filter-grid">
          <Field label={t('admin.search')} value={query} maxLength={200} onChange={(event) => { setQuery(event.target.value); setPage(1); }} />
          <Field label={t('admin.targetAudience')} value={audience} maxLength={255} onChange={(event) => { setAudience(event.target.value); setPage(1); }} />
          <Field label={t('admin.from')} type="date" value={from} onChange={(event) => { setFrom(event.target.value); setPage(1); }} />
          <Field label={t('admin.to')} type="date" value={to} onChange={(event) => { setTo(event.target.value); setPage(1); }} />
          <Field as="select" label={t('admin.sort')} value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}>
            <option value="startDate">{t('admin.startDate')}</option>
            <option value="endDate">{t('admin.endDate')}</option>
            <option value="adTitle">{t('admin.adTitle')}</option>
            <option value="status">{t('admin.status')}</option>
          </Field>
          <div>
            <p className="muted">{t('admin.status')}</p>
            <ChipFilter
              label={t('admin.status')}
              value={filter}
              onChange={(next) => { if (listSections.list.loading || submitting) return; setFilter(next); setPage(1); }}
              options={[
                { value: '', label: t('admin.allStatuses') },
                ...STATUSES.map((value) => ({ value, label: statusLabel(value) })),
              ]}
            />
          </div>
        </div>
        <div className="actions">
          <button type="button" className="ghost" onClick={resetFilters}>{t('common.reset')}</button>
        </div>
        <PageState
          loading={listSections.list.loading}
          error={listSections.list.error}
          onRetry={() => retryList('list')}
          empty={!ads.length}
          emptyText={t('common.empty')}
        >
          {() => (
            <>
              <div className="table-wrap">
                <table className="admin-table ops-table responsive-table">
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
                    {ads.map((ad) => (
                      <tr key={ad.id}>
                        <td data-label={t('admin.adTitle')}><strong><LimitedText>{ad.adTitle}</LimitedText></strong></td>
                        <td data-label={t('admin.status')}><StatusBadge tone={statusTone(ad.status)}>{statusLabel(ad.status)}</StatusBadge></td>
                        <td data-label={t('admin.adContent')}><div className="clamp-two wrap-anywhere" title={typeof ad.adContent === 'string' ? ad.adContent : undefined}>{ad.adContent}</div></td>
                        <td data-label={t('admin.mediaUrl')}>{ad.mediaUrl && <a href={ad.mediaUrl} target="_blank" rel="noreferrer"><LimitedText title={ad.mediaUrl}>{ad.mediaUrl}</LimitedText></a>}</td>
                        <td data-label={t('admin.targetAudience')}><div className="clamp-two wrap-anywhere" title={typeof ad.targetAudience === 'string' ? ad.targetAudience : undefined}>{ad.targetAudience}</div></td>
                        <td data-label={t('admin.frequency')}>{ad.frequency}</td>
                        <td data-label={`${t('admin.startDate')} / ${t('admin.endDate')}`} className="muted">{formatDate(ad.startDate, i18n.language)} / {formatDate(ad.endDate, i18n.language)}</td>
                        <td data-label={t('common.actions')}>
                          <div className="status-line">
                            <button type="button" className="ghost" disabled={submitting} onClick={() => setPreviewAd(ad)}>{t('admin.preview')}</button>
                            <button type="button" className="ghost" disabled={rowBusy(ad) || submitting} onClick={() => edit(ad)}>
                              {editingId === ad.id && detailLoading ? t('common.busy') : t('common.edit')}
                            </button>
                            <button
                              type="button"
                              className="ghost"
                              disabled={rowBusy(ad) || submitting}
                              onClick={() => setDeletingId(ad.id)}
                            >
                              {deletingId === ad.id ? t('common.busy') : t('admin.deleteAd')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination meta={listSections.list.meta} onChange={({ page: next }) => setPage(next)} />
            </>
          )}
        </PageState>
      </div>
      <form className="card" onSubmit={submit}>
        <h2>{editingId != null ? t('admin.editAd') : t('admin.createAd')}</h2>
        <div className="form-preview-grid">
          <div>
            <Field label={t('admin.adTitle')} value={form.adTitle} onChange={set('adTitle')} error={fields.adTitle} required maxLength={255} />
            <Field as="textarea" rows={3} label={t('admin.adContent')} value={form.adContent} onChange={set('adContent')} error={fields.adContent} maxLength={5000} />
            <Field label={t('admin.mediaUrl')} value={form.mediaUrl} onChange={set('mediaUrl')} error={fields.mediaUrl} maxLength={500} />
            <Field label={t('admin.targetAudience')} value={form.targetAudience} onChange={set('targetAudience')} error={fields.targetAudience} maxLength={255} />
            <Field label={t('admin.frequency')} type="number" min={1} max={100} value={form.frequency} onChange={set('frequency')} error={fields.frequency} required />
            <Field as="select" label={t('admin.status')} value={form.status} onChange={set('status')} error={fields.status}>
              {STATUSES.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}
            </Field>
            <Field label={t('admin.startDate')} type="datetime-local" value={form.startDate} onChange={set('startDate')} error={fields.startDate} />
            <Field label={t('admin.endDate')} type="datetime-local" value={form.endDate} onChange={set('endDate')} error={fields.endDate} />
          </div>
          <aside className="ad-preview-panel">
            <h3>{t('admin.preview')}</h3>
            {renderPreview(form)}
          </aside>
        </div>
        {detailSections.detail.error && <InlineAlert tone="error">{detailSections.detail.error}</InlineAlert>}
        {error && <InlineAlert tone="error">{error}</InlineAlert>}
        {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
        <button disabled={submitting || detailLoading}>{submitting ? t('common.saving') : t('common.save')}</button>
        {editingId != null && (
          <button type="button" className="ghost" disabled={submitting} onClick={() => { clearForm(); setError(''); setMsg(''); }}>
            {t('common.cancel')}
          </button>
        )}
      </form>
      <Modal
        open={Boolean(previewAd)}
        onClose={() => setPreviewAd(null)}
        title={`${t('admin.preview')}: ${previewAd?.adTitle || ''}`}
        closeLabel={t('common.close')}
        size="wide"
      >
        {previewAd && renderPreview(previewAd)}
      </Modal>
      <ConfirmDialog
        open={deletingId != null}
        onClose={() => setDeletingId(null)}
        onConfirm={() => remove(deletingId)}
        title={t('admin.deleteAd')}
        message={t('admin.confirmDelete')}
        confirmLabel={t('common.delete')}
        tone="error"
        busy={submitting}
      />
    </>
  );
}

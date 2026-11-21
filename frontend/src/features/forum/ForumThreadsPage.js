import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { forum } from '../../api/modules';
import { hasRole, useAuth } from '../../auth/AuthContext';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { ChipFilter, formatDate, InlineAlert, LimitedText, PageHeader, StatusBadge } from '../../components/ui';
import ReportForm from '../moderation/ReportForm';

const LIMIT = 20;
const EMPTY_THREAD = { categoryId: '', title: '', threadBody: '' };

export default function ForumThreadsPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const categoryId = searchParams.get('category_id') || '';
  const q = searchParams.get('q') || '';
  const [filters, setFilters] = useState({ categoryId, q });
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [form, setForm] = useState(EMPTY_THREAD);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [edit, setEdit] = useState(EMPTY_THREAD);
  const [editErrors, setEditErrors] = useState({});
  const [editError, setEditError] = useState('');
  const [rowError, setRowError] = useState('');

  const canWrite = !!user && user.accountStatus === 'active';
  const canModerate = ['admin', 'moderator', 'post_moderator', 'forum_moderator', 'forum_owner'].some((role) => hasRole(user, role));
  const canManage = (row) => canWrite && (String(row.creatorId) === String(user.id) || canModerate);

  useEffect(() => { setFilters({ categoryId, q }); }, [categoryId, q]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await forum.listThreads({
        ...(categoryId ? { category_id: categoryId } : {}),
        ...(q ? { q } : {}),
        page,
        limit: LIMIT,
      });
      setRows(result.data || []);
      setMeta(result.meta || null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [categoryId, q, page]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    let active = true;
    forum.listCategories({ page: 1, limit: 100 })
      .then((result) => { if (active) { setCategories(result.data || []); setCategoryError(''); } })
      .catch((err) => { if (active) setCategoryError(errorMessage(err)); });
    return () => { active = false; };
  }, []);

  const refresh = () => {
    setPage(1);
    if (page === 1) load();
  };

  const applyFilters = (e) => {
    e.preventDefault();
    const next = {};
    if (filters.categoryId) next.category_id = filters.categoryId;
    if (filters.q) next.q = filters.q;
    setSearchParams(next, { replace: true });
    setPage(1);
    setError('');
  };

  const resetFilters = () => {
    setFilters({ categoryId: '', q: '' });
    setSearchParams({}, { replace: true });
    setPage(1);
    setError('');
  };

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    setFormError('');
    setErrors({});
    try {
      await forum.createThread({ categoryId: Number(form.categoryId), title: form.title, threadBody: form.threadBody });
      setForm(EMPTY_THREAD);
      setMsg(t('forum.created'));
      refresh();
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (row) => {
    setEditing(row.id);
    setEdit({ categoryId: String(row.categoryId), title: row.title || '', threadBody: row.threadBody || '' });
    setEditErrors({});
    setEditError('');
    setMsg('');
    setRowError('');
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setEditErrors({});
    setEditError('');
    setMsg('');
    try {
      const updated = await forum.updateThread(editing, { categoryId: Number(edit.categoryId), title: edit.title, threadBody: edit.threadBody });
      setRows((current) => current.map((row) => (row.id === editing ? updated?.data || updated : row)));
      setEditing(null);
      setMsg(t('forum.updated'));
    } catch (err) {
      setEditErrors(fieldErrors(err));
      setEditError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id) => {
    setBusy(true);
    setMsg('');
    setRowError('');
    try {
      await forum.removeThread(id);
      if (editing === id) setEditing(null);
      setMsg(t('forum.deleted'));
      refresh();
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const moderate = async (row, patch) => {
    setBusy(true);
    setMsg('');
    setRowError('');
    try {
      const result = await forum.moderateThread(row.id, patch);
      const updated = result?.data || result;
      setRows((current) => current.map((item) => (String(item.id) === String(row.id) ? updated : item)));
      setMsg(t('forum.threadUpdated'));
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const statusTone = { hidden: 'warning', removed: 'error' };

  const categoryOptions = categories.map((category) => (
    <option key={category.id} value={category.id}>{category.categoryName}</option>
  ));
  const categoryChips = [
    { value: 'all', label: t('forum.allCategories') },
    ...categories.map((category) => ({ value: String(category.id), label: <LimitedText>{category.categoryName}</LimitedText> })),
  ];

  return (
    <>
      <PageHeader eyebrow={t('ux.community')} title={t('forum.threadTitle')} />
      <section className="card">
        <form onSubmit={applyFilters}>
          <ChipFilter
            label={t('forum.category')}
            options={categoryChips}
            value={filters.categoryId || 'all'}
            onChange={(value) => setFilters({ ...filters, categoryId: value === 'all' ? '' : value })}
          />
          <Field label={t('forum.search')} value={filters.q} maxLength={200} onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
          <div className="actions">
            <button type="submit" disabled={loading}>{t('common.apply')}</button>
            <button type="button" className="ghost" disabled={loading} onClick={resetFilters}>{t('common.reset')}</button>
          </div>
        </form>
        {categoryError && <InlineAlert tone="error">{categoryError}</InlineAlert>}
      </section>
      {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
      {canWrite && (
        <form className="card" onSubmit={create}>
          <h2>{t('forum.createThread')}</h2>
          <Field as="select" label={t('forum.category')} value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} error={errors.categoryId} required>
            <option value="">{t('forum.category')}</option>
            {categoryOptions}
          </Field>
          <Field label={t('forum.titleField')} value={form.title} maxLength={255} onChange={(e) => setForm({ ...form, title: e.target.value })} error={errors.title} required />
          <Field as="textarea" rows={5} label={t('forum.body')} value={form.threadBody} onChange={(e) => setForm({ ...form, threadBody: e.target.value })} error={errors.threadBody} required />
          {formError && <InlineAlert tone="error">{formError}</InlineAlert>}
          <button disabled={busy}>{busy ? t('common.saving') : t('forum.createThread')}</button>
        </form>
      )}
      <section className="card">
        <PageState loading={loading} error={error} empty={!rows.length} emptyText={t('forum.emptyThreads')} onRetry={load}>
          <>
            <div className="quick-grid">
                {rows.map((row) => {
                  const date = formatDate(row.createdAt, i18n.language);
                  const preview = String(row.threadBody).replace(/<[^>]*>/g, ' ');
                  return (
                    <article className="thread-card" key={row.id}>
                      <h3><Link to={`/forum/threads/${row.id}`}><LimitedText>{row.title}</LimitedText></Link></h3>
                      {row.threadBody && <p className="clamp-two wrap-anywhere" title={typeof preview === 'string' ? preview : undefined}>{preview}</p>}
                    <div className="thread-meta">
                      <span>{t('forum.category')}: {categories.find((category) => String(category.id) === String(row.categoryId))?.categoryName || row.categoryId}</span>
                      {date && <span>{date}</span>}
                      {row.moderationStatus && row.moderationStatus !== 'visible' && (
                        <StatusBadge tone={statusTone[row.moderationStatus] || 'neutral'}>{t(`forum.postStatus.${row.moderationStatus}`)}</StatusBadge>
                      )}
                      <Link to={`/forum/threads/${row.id}`}><StatusBadge tone="info">{t('ux.openThread')}</StatusBadge></Link>
                      {canWrite && String(row.creatorId) !== String(user.id) && (
                        <ReportForm targetType="forum_thread" targetId={row.id} />
                      )}
                    </div>
                    {canManage(row) && (
                      <div className="actions">
                        {editing === row.id ? (
                          <form onSubmit={saveEdit}>
                            <Field as="select" label={t('forum.category')} value={edit.categoryId} onChange={(e) => setEdit({ ...edit, categoryId: e.target.value })} error={editErrors.categoryId} required>
                              <option value="">{t('forum.category')}</option>
                              {categoryOptions}
                            </Field>
                            <Field label={t('forum.titleField')} value={edit.title} maxLength={255} onChange={(e) => setEdit({ ...edit, title: e.target.value })} error={editErrors.title} required />
                            <Field as="textarea" rows={5} label={t('forum.body')} value={edit.threadBody} onChange={(e) => setEdit({ ...edit, threadBody: e.target.value })} error={editErrors.threadBody} required />
                            {editError && <InlineAlert tone="error">{editError}</InlineAlert>}
                            <button disabled={busy}>{busy ? t('common.saving') : t('common.save')}</button>
                            <button type="button" className="ghost" disabled={busy} onClick={() => setEditing(null)}>{t('common.cancel')}</button>
                          </form>
                        ) : (
                          <>
                            <button type="button" className="ghost" onClick={() => startEdit(row)}>{t('common.edit')}</button>
                            <ConfirmButton onClick={() => remove(row.id)} message={t('forum.confirmDelete')} disabled={busy}>{t('common.delete')}</ConfirmButton>
                          </>
                        )}
                        {canModerate && (
                          <>
                            <button type="button" className="ghost" disabled={busy} onClick={() => moderate(row, { isPinned: !row.isPinned })}>
                              {row.isPinned ? t('forum.unpin') : t('forum.pin')}
                            </button>
                            <button type="button" className="ghost" disabled={busy} onClick={() => moderate(row, { isLocked: !row.isLocked })}>
                              {row.isLocked ? t('forum.unlock') : t('forum.lock')}
                            </button>
                            {row.moderationStatus === 'hidden' ? (
                              <button type="button" className="ghost" disabled={busy} onClick={() => moderate(row, { moderationStatus: 'visible' })}>{t('forum.show')}</button>
                            ) : (
                              <button type="button" className="ghost" disabled={busy} onClick={() => moderate(row, { moderationStatus: 'hidden' })}>{t('forum.hide')}</button>
                            )}
                            <ConfirmButton className="ghost" disabled={busy} message={t('forum.removeConfirm')} onClick={() => moderate(row, { moderationStatus: 'removed' })}>
                              {t('forum.remove')}
                            </ConfirmButton>
                          </>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
            <Pagination meta={meta} onChange={(next) => setPage(next.page)} />
          </>
        </PageState>
        {rowError && <InlineAlert tone="error">{rowError}</InlineAlert>}
      </section>
    </>
  );
}

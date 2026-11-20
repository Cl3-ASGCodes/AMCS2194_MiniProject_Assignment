import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { forum } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';

const LIMIT = 20;
const EMPTY_THREAD = { categoryId: '', title: '', threadBody: '' };

export default function ForumThreadsPage() {
  const { t } = useTranslation();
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
  const canManage = (row) => canWrite && (String(row.creatorId) === String(user.id) || user.role === 'moderator' || user.role === 'admin');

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
      setRows((current) => current.map((row) => (row.id === editing ? updated : row)));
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

  const categoryOptions = categories.map((category) => (
    <option key={category.id} value={category.id}>{category.categoryName}</option>
  ));

  return (
    <>
      <div className="card">
        <h1>{t('forum.threadTitle')}</h1>
        <form onSubmit={applyFilters}>
          <Field as="select" label={t('forum.category')} value={filters.categoryId} onChange={(e) => setFilters({ ...filters, categoryId: e.target.value })}>
            <option value="">{t('forum.allCategories')}</option>
            {categoryOptions}
          </Field>
          <Field label={t('forum.search')} value={filters.q} maxLength={200} onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
          <button type="submit" disabled={loading}>{t('common.apply')}</button>
          <button type="button" className="ghost" disabled={loading} onClick={resetFilters}>{t('common.reset')}</button>
        </form>
        {categoryError && <p className="err">{categoryError}</p>}
      </div>
      {msg && <p className="ok">{msg}</p>}
      {canWrite && (
        <form className="card" onSubmit={create}>
          <h2>{t('forum.createThread')}</h2>
          <Field as="select" label={t('forum.category')} value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} error={errors.categoryId} required>
            <option value="">{t('forum.category')}</option>
            {categoryOptions}
          </Field>
          <Field label={t('forum.titleField')} value={form.title} maxLength={255} onChange={(e) => setForm({ ...form, title: e.target.value })} error={errors.title} required />
          <Field as="textarea" rows={5} label={t('forum.body')} value={form.threadBody} onChange={(e) => setForm({ ...form, threadBody: e.target.value })} error={errors.threadBody} required />
          {formError && <p className="err">{formError}</p>}
          <button disabled={busy}>{busy ? t('common.saving') : t('forum.createThread')}</button>
        </form>
      )}
      <div className="card">
        <PageState loading={loading} error={error} empty={!rows.length} emptyText={t('forum.emptyThreads')} onRetry={load}>
          <>
            <ul className="list">
              {rows.map((row) => (
                <li key={row.id}>
                  <div>
                    <Link to={`/forum/threads/${row.id}`}>{row.title}</Link>
                    <span className="muted"> {categories.find((category) => category.id === row.categoryId)?.categoryName || row.categoryId}</span>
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
                          {editError && <p className="err">{editError}</p>}
                          <button disabled={busy}>{busy ? t('common.saving') : t('common.save')}</button>
                          <button type="button" className="ghost" disabled={busy} onClick={() => setEditing(null)}>{t('common.cancel')}</button>
                        </form>
                      ) : (
                        <>
                          <button type="button" className="ghost" onClick={() => startEdit(row)}>{t('common.edit')}</button>
                          <ConfirmButton onClick={() => remove(row.id)} message={t('forum.confirmDelete')} disabled={busy}>{t('common.delete')}</ConfirmButton>
                        </>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <Pagination meta={meta} onChange={(next) => setPage(next.page)} />
          </>
        </PageState>
        {rowError && <p className="err">{rowError}</p>}
      </div>
    </>
  );
}

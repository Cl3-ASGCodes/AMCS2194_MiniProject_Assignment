import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { forum } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';

const LIMIT = 20;

export default function ForumCategoriesPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ categoryName: '', description: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const isAdmin = !!user && user.role === 'admin' && user.accountStatus === 'active';

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await forum.listCategories({ page, limit: LIMIT });
      setRows(result.data || []);
      setMeta(result.meta || null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { load(); }, [load]);

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    setFormError('');
    setErrors({});
    try {
      await forum.createCategory({ categoryName: form.categoryName, description: form.description || undefined });
      setForm({ categoryName: '', description: '' });
      setMsg(t('forum.created'));
      setPage(1);
      if (page === 1) load();
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {msg && <p className="ok">{msg}</p>}
      {isAdmin && (
        <form className="card" onSubmit={create}>
          <h2>{t('forum.createCategory')}</h2>
          <Field label={t('forum.categoryName')} value={form.categoryName} maxLength={100} onChange={(e) => setForm({ ...form, categoryName: e.target.value })} error={errors.categoryName} required />
          <Field as="textarea" rows={3} label={t('forum.description')} value={form.description} maxLength={2000} onChange={(e) => setForm({ ...form, description: e.target.value })} error={errors.description} />
          {formError && <p className="err">{formError}</p>}
          <button disabled={busy}>{busy ? t('common.saving') : t('forum.createCategory')}</button>
        </form>
      )}
      <div className="card">
        <h1>{t('forum.categoryTitle')}</h1>
        <PageState loading={loading} error={error} empty={!rows.length} emptyText={t('forum.emptyCategories')} onRetry={load}>
          <>
            <ul className="list">
              {rows.map((row) => (
                <li key={row.id}>
                  <Link to={`/forum/threads?category_id=${row.id}`}>{row.categoryName}</Link>
                  {row.description && <p className="muted">{row.description}</p>}
                </li>
              ))}
            </ul>
            <Pagination meta={meta} onChange={(next) => setPage(next.page)} />
          </>
        </PageState>
      </div>
    </>
  );
}

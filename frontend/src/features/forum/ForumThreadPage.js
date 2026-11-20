import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import DOMPurify from 'dompurify';
import { errorMessage, fieldErrors } from '../../api/client';
import { forum } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';

export default function ForumThreadPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t } = useTranslation();
  const { user } = useAuth();
  const [thread, setThread] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ categoryId: '', title: '', threadBody: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const canWrite = !!user && user.accountStatus === 'active';
  const canManage = !!thread && canWrite && (String(thread.creatorId) === String(user.id) || user.role === 'moderator' || user.role === 'admin');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setThread(await forum.getThread(id));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    let active = true;
    forum.listCategories({ page: 1, limit: 100 })
      .then((result) => { if (active) { setCategories(result.data || []); setCategoryError(''); } })
      .catch((err) => { if (active) setCategoryError(errorMessage(err)); });
    return () => { active = false; };
  }, []);

  const startEdit = () => {
    setForm({ categoryId: String(thread.categoryId || ''), title: thread.title || '', threadBody: thread.threadBody || '' });
    setEditing(true);
    setErrors({});
    setFormError('');
    setMsg('');
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    setFormError('');
    setErrors({});
    try {
      const updated = await forum.updateThread(id, { categoryId: Number(form.categoryId), title: form.title, threadBody: form.threadBody });
      setThread(updated);
      setEditing(false);
      setMsg(t('forum.updated'));
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setMsg('');
    setFormError('');
    try {
      await forum.removeThread(id);
      nav('/forum/threads');
    } catch (err) {
      setFormError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <h1>{t('forum.threadDetailTitle')}</h1>
      <Link to="/forum/threads">{t('common.back')}</Link>
      {msg && <p className="ok">{msg}</p>}
      {categoryError && <p className="err">{categoryError}</p>}
      <PageState loading={loading} error={error} empty={!thread} onRetry={load}>
        <>
          <h2>{thread.title}</h2>
          <p className="muted">{t('forum.category')}: {categories.find((category) => category.id === thread.categoryId)?.categoryName || thread.categoryId}</p>
          <div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(thread.threadBody || '') }} />
          {canManage && !editing && (
            <div className="actions">
              <button type="button" className="ghost" onClick={startEdit}>{t('forum.editThread')}</button>
              <ConfirmButton onClick={remove} message={t('forum.confirmDelete')} disabled={busy}>{t('forum.deleteThread')}</ConfirmButton>
            </div>
          )}
          {canManage && editing && (
            <form onSubmit={save}>
              <Field as="select" label={t('forum.category')} value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} error={errors.categoryId} required>
                <option value="">{t('forum.category')}</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.categoryName}</option>)}
              </Field>
              <Field label={t('forum.titleField')} value={form.title} maxLength={255} onChange={(e) => setForm({ ...form, title: e.target.value })} error={errors.title} required />
              <Field as="textarea" rows={8} label={t('forum.body')} value={form.threadBody} onChange={(e) => setForm({ ...form, threadBody: e.target.value })} error={errors.threadBody} required />
              {formError && <p className="err">{formError}</p>}
              <button disabled={busy}>{busy ? t('common.saving') : t('common.save')}</button>
              <button type="button" className="ghost" disabled={busy} onClick={() => setEditing(false)}>{t('common.cancel')}</button>
            </form>
          )}
          {formError && !editing && <p className="err">{formError}</p>}
        </>
      </PageState>
    </div>
  );
}

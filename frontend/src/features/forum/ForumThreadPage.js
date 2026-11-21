import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import DOMPurify from 'dompurify';
import { errorMessage, fieldErrors } from '../../api/client';
import { forum } from '../../api/modules';
import { hasRole, useAuth } from '../../auth/AuthContext';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import { formatDate, InlineAlert, LimitedText, PageHeader, StatusBadge } from '../../components/ui';
import ReportForm from '../moderation/ReportForm';

export default function ForumThreadPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t, i18n } = useTranslation();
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
  const canModerate = ['admin', 'moderator', 'post_moderator', 'forum_moderator', 'forum_owner'].some((role) => hasRole(user, role));
  const canManage = !!thread && canWrite && (String(thread?.creatorId) === String(user.id) || canModerate);
  const categoryName = thread
    ? (categories.find((category) => String(category.id) === String(thread?.categoryId))?.categoryName || thread?.categoryId)
    : '';
  const date = formatDate(thread?.createdAt, i18n.language);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await forum.getThread(id);
      setThread(result?.data || result);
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
    setForm({ categoryId: String(thread?.categoryId || ''), title: thread?.title || '', threadBody: thread?.threadBody || '' });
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
      setThread(updated?.data || updated);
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

  const moderate = async (patch) => {
    setBusy(true);
    setMsg('');
    setFormError('');
    try {
      const result = await forum.moderateThread(id, patch);
      setThread(result?.data || result);
      setMsg(t('forum.threadUpdated'));
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow={t('ux.community')}
        title={t('forum.threadDetailTitle')}
        actions={<Link className="btn ghost" to="/forum/threads">{t('common.back')}</Link>}
      />
      {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
      {categoryError && <InlineAlert tone="error">{categoryError}</InlineAlert>}
      <section className="card">
        <PageState loading={loading} error={error} empty={!thread} onRetry={load}>
          <article className="thread-card">
            <h2><LimitedText>{thread?.title}</LimitedText></h2>
            <div className="thread-meta">
              <StatusBadge tone="info">{t('forum.category')}: <LimitedText>{categoryName}</LimitedText></StatusBadge>
              {thread?.moderationStatus && thread?.moderationStatus !== 'visible' && (
                <StatusBadge tone={thread?.moderationStatus === 'removed' ? 'error' : 'warning'}>
                  {t(`forum.postStatus.${thread?.moderationStatus}`)}
                </StatusBadge>
              )}
              {date && <span>{date}</span>}
              {canWrite && thread && String(thread?.creatorId) !== String(user.id) && (
                <ReportForm targetType="forum_thread" targetId={thread?.id} />
              )}
            </div>
            <div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(thread?.threadBody || '') }} />
            {canManage && !editing && (
              <div className="actions">
                <button type="button" className="ghost" onClick={startEdit}>{t('forum.editThread')}</button>
                <ConfirmButton onClick={remove} message={t('forum.confirmDelete')} disabled={busy}>{t('forum.deleteThread')}</ConfirmButton>
                {canModerate && (
                  <>
                    <button type="button" className="ghost" disabled={busy} onClick={() => moderate({ isPinned: !thread?.isPinned })}>
                      {thread?.isPinned ? t('forum.unpin') : t('forum.pin')}
                    </button>
                    <button type="button" className="ghost" disabled={busy} onClick={() => moderate({ isLocked: !thread?.isLocked })}>
                      {thread?.isLocked ? t('forum.unlock') : t('forum.lock')}
                    </button>
                    {thread?.moderationStatus === 'hidden' ? (
                      <button type="button" className="ghost" disabled={busy} onClick={() => moderate({ moderationStatus: 'visible' })}>{t('forum.show')}</button>
                    ) : (
                      <button type="button" className="ghost" disabled={busy} onClick={() => moderate({ moderationStatus: 'hidden' })}>{t('forum.hide')}</button>
                    )}
                    <ConfirmButton className="ghost" disabled={busy} message={t('forum.removeConfirm')} onClick={() => moderate({ moderationStatus: 'removed' })}>
                      {t('forum.remove')}
                    </ConfirmButton>
                  </>
                )}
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
                {formError && <InlineAlert tone="error">{formError}</InlineAlert>}
                <button disabled={busy}>{busy ? t('common.saving') : t('common.save')}</button>
                <button type="button" className="ghost" disabled={busy} onClick={() => setEditing(false)}>{t('common.cancel')}</button>
              </form>
            )}
            {formError && !editing && <InlineAlert tone="error">{formError}</InlineAlert>}
          </article>
        </PageState>
      </section>
    </>
  );
}

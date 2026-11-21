import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { posts } from '../../api/modules';
import { hasRole, useAuth } from '../../auth/AuthContext';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import { InlineAlert, PageHeader, PostCard, Shelf, StatusBadge } from '../../components/ui';
import ReportForm from '../moderation/ReportForm';

export default function PostDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t } = useTranslation();
  const { user } = useAuth();
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ postContent: '', mediaUrl: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const canWrite = !!user && user.accountStatus === 'active';
  const canManage = !!post && canWrite && (String(post.authorId) === String(user.id) || hasRole(user, 'moderator') || hasRole(user, 'admin'));
  const isOwner = !!post && !!user && String(user.id) === String(post.authorId);
  const roleLabel = (value) => t(
    hasRole(value, 'admin') ? 'ux.roleAdmin'
      : hasRole(value, 'moderator') ? 'ux.roleModerator'
        : hasRole(value, 'creator') ? 'ux.roleCreator'
          : 'ux.roleUser',
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await posts.get(id);
      setPost(result?.data || result);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const startEdit = () => {
    setForm({ postContent: post.postContent || '', mediaUrl: post.mediaUrl || '' });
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
      const updated = await posts.update(id, { postContent: form.postContent, mediaUrl: form.mediaUrl || null });
      setPost(updated?.data || updated);
      setEditing(false);
      setMsg(t('posts.updated'));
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
      await posts.remove(id);
      nav('/posts');
    } catch (err) {
      setFormError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow={t('ux.community')}
        title={t('posts.detailTitle')}
        actions={(
          <div className="status-line">
            {post && <StatusBadge tone="info">{t('feed.postLabel')}</StatusBadge>}
            <Link className="btn ghost" to="/posts">{t('common.back')}</Link>
          </div>
        )}
      />
      {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
      <PageState loading={loading} error={error} empty={!post} emptyText={t('posts.notFound')} onRetry={load}>
        <div className="detail-layout">
          <Shelf title={t('posts.detailTitle')}>
            <PostCard
              post={post || {}}
              authorLabel={t('posts.author')}
              mediaLabel={t('posts.mediaUrl')}
              actions={!editing ? (
                <>
                  {canManage && (
                    <>
                      <button type="button" className="link" onClick={startEdit}>{t('posts.edit')}</button>
                      <ConfirmButton onClick={remove} message={t('posts.confirmDelete')} disabled={busy}>{t('posts.delete')}</ConfirmButton>
                    </>
                  )}
                  {canWrite && post && !isOwner && (
                    <ReportForm targetType="feed_post" targetId={post.id} />
                  )}
                </>
              ) : null}
            >
              {canManage && editing && (
                <form className="inline-edit" onSubmit={save}>
                  <Field as="textarea" rows={4} label={t('posts.postContent')} value={form.postContent} maxLength={500} onChange={(e) => setForm({ ...form, postContent: e.target.value })} error={errors.postContent} required />
                  <Field label={t('posts.mediaUrl')} value={form.mediaUrl} maxLength={500} onChange={(e) => setForm({ ...form, mediaUrl: e.target.value })} error={errors.mediaUrl} />
                  {formError && <InlineAlert tone="error">{formError}</InlineAlert>}
                  <div className="actions">
                    <button disabled={busy}>{busy ? t('common.saving') : t('common.save')}</button>
                    <button type="button" className="ghost" disabled={busy} onClick={() => setEditing(false)}>{t('common.cancel')}</button>
                  </div>
                </form>
              )}
              {formError && !editing && <InlineAlert tone="error">{formError}</InlineAlert>}
            </PostCard>
          </Shelf>
          <aside className="card">
            <p className="eyebrow">{t('ux.account')}</p>
            <h2>{t('posts.author')}</h2>
            <p className="muted">{post?.authorId}</p>
            <StatusBadge tone={isOwner ? 'info' : 'neutral'}>
              {isOwner ? roleLabel(user) : t('ux.fromCreator')}
            </StatusBadge>
          </aside>
        </div>
      </PageState>
    </>
  );
}

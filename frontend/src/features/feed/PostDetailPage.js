import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { posts } from '../../api/modules';
import { hasRole, useAuth } from '../../auth/AuthContext';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import { InlineAlert, PageHeader, PostCard, Shelf, StatusBadge } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import ReportForm from '../moderation/ReportForm';

export default function PostDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t } = useTranslation();
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ postContent: '', mediaUrl: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [msg, setMsg] = useState('');
  const [busyKey, setBusyKey] = useState('');
  const [editedPost, setEditedPost] = useState({ id: null, value: null });

  const loaders = useMemo(() => ({
    post: (params, { signal }) => posts.get(params, { signal }),
  }), []);
  const { sections, retry } = useAsyncSections(loaders, id);
  const section = sections.post;
  const post = editedPost.id === id ? editedPost.value : section.data;

  const canWrite = !!user && user.accountStatus === 'active';
  const canManage = !!post && canWrite && (String(post.authorId) === String(user.id) || hasRole(user, 'moderator') || hasRole(user, 'admin'));
  const isOwner = !!post && !!user && String(user.id) === String(post.authorId);
  const roleLabel = (value) => t(
    hasRole(value, 'admin') ? 'ux.roleAdmin'
      : hasRole(value, 'moderator') ? 'ux.roleModerator'
        : hasRole(value, 'creator') ? 'ux.roleCreator'
          : 'ux.roleUser',
  );

  const startEdit = () => {
    setForm({ postContent: post.postContent || '', mediaUrl: post.mediaUrl || '' });
    setEditing(true);
    setErrors({});
    setFormError('');
    setMsg('');
  };

  const save = async (e) => {
    e.preventDefault();
    setBusyKey('save');
    setMsg('');
    setFormError('');
    setErrors({});
    try {
      const updated = await posts.update(id, { postContent: form.postContent, mediaUrl: form.mediaUrl || null });
      const next = updated?.data !== undefined ? updated.data : updated;
      setEditedPost({ id, value: next });
      setEditing(false);
      setMsg(t('posts.updated'));
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
    } finally {
      setBusyKey('');
    }
  };

  const remove = async () => {
    setBusyKey('delete');
    setMsg('');
    setFormError('');
    try {
      await posts.remove(id);
      nav('/posts');
    } catch (err) {
      setFormError(errorMessage(err));
      setBusyKey('');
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
      <PageState
        loading={section.loading}
        error={section.error}
        empty={!post}
        emptyText={t('posts.notFound')}
        onRetry={() => retry('post')}
      >
        {() => (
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
                        <ConfirmButton onClick={remove} message={t('posts.confirmDelete')} disabled={busyKey === 'delete'}>{t('posts.delete')}</ConfirmButton>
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
                      <button disabled={busyKey === 'save'}>{busyKey === 'save' ? t('common.saving') : t('common.save')}</button>
                      <button type="button" className="ghost" disabled={busyKey === 'save'} onClick={() => setEditing(false)}>{t('common.cancel')}</button>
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
        )}
      </PageState>
    </>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorCode, errorMessage, fieldErrors } from '../../api/client';
import { posts } from '../../api/modules';
import { hasRole, useAuth } from '../../auth/AuthContext';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import {
  AuthorLink, InlineAlert, LockedPostCard, PageHeader, PostCard, Shelf, StatusBadge,
} from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import ReportForm from '../moderation/ReportForm';
import CommentModal from './CommentModal';
import useEngagementControls, { EngagementNotice } from './engagement';

const findLockedAuthor = async (postId, signal) => {
  if (typeof posts.list !== 'function') return null;
  try {
    const listing = await posts.list({ page: 1, limit: 100 }, { signal });
    const rows = listing?.rows ?? listing?.data ?? [];
    const match = (Array.isArray(rows) ? rows : []).find((row) => String(row?.id) === String(postId));
    return match?.authorId ?? match?.author?.id ?? match?.creatorId ?? null;
  } catch (_) {
    return null;
  }
};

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
  const [locked, setLocked] = useState(null);
  const engagement = useEngagementControls();

  useEffect(() => setLocked(null), [id]);

  const loaders = useMemo(() => ({
    post: async (params, { signal }) => {
      try {
        return await posts.get(params, { signal });
      } catch (err) {
        if (errorCode(err) !== 'CONTENT_LOCKED') throw err;
        const details = err?.response?.data?.error?.details || {};
        const knownAuthor = details.authorId ?? details.creatorId ?? details.post?.authorId;
        const authorId = knownAuthor ?? await findLockedAuthor(id, signal);
        setLocked({ authorId, details });
        throw err;
      }
    },
  }), [id]);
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
  const lockedTier = locked?.details?.requiredTierName;
  const lockedTo = locked?.authorId != null
    ? `/tiers?creatorId=${encodeURIComponent(locked.authorId)}`
    : '/tiers';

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

  const authorAside = (authorId, author, username, displayName, owner) => (
    <aside className="card">
      <p className="eyebrow">{t('ux.account')}</p>
      <h2>{t('posts.author')}</h2>
      <AuthorLink
        author={author}
        authorId={authorId}
        username={username}
        displayName={displayName || author?.displayName || author?.username}
      />
      <StatusBadge tone={owner ? 'info' : 'neutral'}>
        {owner ? roleLabel(user) : t('ux.fromCreator')}
      </StatusBadge>
    </aside>
  );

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
      <EngagementNotice gate={engagement.gate} notice={engagement.notice} />
      {locked ? (
        <div className="detail-layout">
          <Shelf title={t('posts.detailTitle')}>
            <LockedPostCard
              post={{
                locked: true,
                authorId: locked.authorId,
                author: locked.details.author,
                access: locked.details,
                teaser: {
                  title: t('social.lockedPost'),
                  excerpt: t('social.lockedExcerpt'),
                },
              }}
              badge={t('feed.postLabel')}
              subscribeTo={lockedTo}
            >
              {lockedTier && <p className="muted wrap-anywhere">{lockedTier}</p>}
            </LockedPostCard>
          </Shelf>
          {authorAside(locked.authorId, locked.details.author)}
        </div>
      ) : (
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
                  {...engagement.controls(post)}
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
              {authorAside(post?.authorId, post?.author, post?.username, post?.displayName, isOwner)}
            </div>
          )}
        </PageState>
      )}
      <CommentModal
        open={!!engagement.commentPost}
        post={engagement.commentPost}
        onClose={engagement.closeComment}
        canEngage={engagement.gate.canEngage}
        onCreated={engagement.onCommentCreated}
        onDeleted={engagement.onCommentDeleted}
      />
    </>
  );
}

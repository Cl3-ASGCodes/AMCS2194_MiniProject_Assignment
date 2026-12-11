import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorCode, errorMessage, fieldErrors } from '../../api/client';
import { posts } from '../../api/modules';
import { hasRole, useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import { useToast } from '../../components/Toast';
import {
  AuthorLink, FormNotice, InlineAlert, LockedPostCard, PageHeader, PostCard, Shelf, StatusBadge, StatusLine,
} from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import CommentModal from './CommentModal';
import PostMenu from './PostMenu';
import ShareDialog from './ShareDialog';
import TranslateButton from './TranslateButton';
import useEngagementControls, { EngagementNotice } from './engagement';
import { renderPostContent } from './hashtags';

const TRANSLATION_TARGETS = new Set(['en', 'zh', 'ja', 'id']);

const roleOf = (value, role, contextRole) => {
  if (typeof contextRole === 'function') {
    const result = contextRole(role);
    if (typeof result === 'boolean') return result;
  }
  return typeof hasRole === 'function' ? hasRole(value, role) : false;
};

const findLockedAuthor = async (postId, signal) => {
  if (typeof posts.list !== 'function') return null;
  try {
    const listing = await posts.list({ page: 1, limit: 100 }, { signal });
    const rows = listing?.rows ?? listing?.data ?? [];
    const match = (Array.isArray(rows) ? rows : []).find((row) => String(row?.id) === String(postId));
    if (!match) return null;
    return {
      authorId: match.authorId ?? match.author?.id ?? match.creatorId ?? null,
      username: match.author?.username || match.username || null,
    };
  } catch (_) {
    return null;
  }
};

export default function PostDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t, i18n } = useTranslation();
  const { user, hasRole: canRole } = useAuth();
  const { notify } = useToast();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ postContent: '', mediaUrl: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [msg, setMsg] = useState('');
  const [busyKey, setBusyKey] = useState('');
  const [editedPost, setEditedPost] = useState({ id: null, value: null });
  const [locked, setLocked] = useState(null);
  const engagement = useEngagementControls();
  const [sharePost, setSharePost] = useState(null);

  useEffect(() => setLocked(null), [id]);

  const loaders = useMemo(() => ({
    post: async (params, { signal }) => {
      try {
        return await posts.get(params, { signal });
      } catch (err) {
        if (errorCode(err) !== 'CONTENT_LOCKED') throw err;
        const details = err?.response?.data?.error?.details || {};
        const knownAuthor = details.authorId ?? details.creatorId ?? details.post?.authorId;
        const found = details.author?.username ? null : await findLockedAuthor(id, signal);
        const authorId = knownAuthor ?? found?.authorId ?? null;
        setLocked({ authorId, authorUsername: found?.username || null, details });
        throw err;
      }
    },
  }), [id]);
  const { sections, retry } = useAsyncSections(loaders, id);
  const section = sections.post;
  const post = editedPost.id === id ? editedPost.value : section.data;

  const openShare = (row) => {
    if (!engagement.gate.canEngage || row?.id == null) return;
    setSharePost(row);
  };

  const submitShare = async (comment) => {
    if (!sharePost) return;
    const ok = await engagement.share(sharePost, comment);
    if (ok) setSharePost(null);
  };

  const canWrite = !!user && user.accountStatus === 'active';
  const canManage = !!post && canWrite && (
    String(post.authorId) === String(user.id)
    || roleOf(user, 'moderator', canRole)
    || roleOf(user, 'admin', canRole)
  );
  const isOwner = !!post && !!user && String(user.id) === String(post.authorId);
  const language = String(i18n.language || 'en').split('-')[0];
  const translateTarget = TRANSLATION_TARGETS.has(language) ? language : 'en';
  const translateNotice = TRANSLATION_TARGETS.has(language)
    ? null
    : `${t('posts.translationUnsupported')} ${t('posts.translateToEnglish')}`;
  const roleLabel = (value) => t(
    roleOf(value, 'admin', canRole) ? 'ux.roleAdmin'
      : roleOf(value, 'moderator', canRole) ? 'ux.roleModerator'
        : roleOf(value, 'creator', canRole) ? 'ux.roleCreator'
          : 'ux.roleUser',
  );
  const lockedTier = locked?.details?.requiredTierName;
  const lockedTag = locked?.details?.author?.username || locked?.author?.username || locked?.authorUsername;
  const lockedTo = lockedTag
    ? `/tiers?creator=${encodeURIComponent(lockedTag)}`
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
      // post.mediaUrl is the serializer's signed URL; omit it when unchanged.
      const payload = { postContent: form.postContent };
      if ((form.mediaUrl || '') !== (post.mediaUrl || '')) payload.mediaUrl = form.mediaUrl || null;
      const updated = await posts.update(id, payload);
      const next = updated?.data !== undefined ? updated.data : updated;
      setEditedPost({ id, value: next });
      setEditing(false);
      setMsg(t('posts.updated'));
      notify(t('posts.updated'), 'success');
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
      notify(t('posts.updateFailed'), 'error');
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
      notify(t('posts.deleted'), 'success');
      nav('/posts');
    } catch (err) {
      setFormError(errorMessage(err));
      notify(`${t('posts.deleteFailed')}: ${errorMessage(err)}`, 'error');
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
          <StatusLine>
            {post && <StatusBadge tone="info">{t('feed.postLabel')}</StatusBadge>}
            <Link className="btn ghost" to="/posts">{t('common.back')}</Link>
          </StatusLine>
        )}
      />
      <FormNotice message={msg} />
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
                  onShare={openShare}
                  authorLabel={t('posts.author')}
                  mediaLabel={t('posts.mediaUrl')}
                  mediaAlt={t('posts.mediaAlt')}
                  content={renderPostContent(post?.postContent)}
                  translation={canWrite && post && !post.locked ? (
                    <TranslateButton post={post} target={translateTarget} notice={translateNotice} />
                  ) : null}
                  actions={!editing ? (
                    <PostMenu
                      post={post}
                      canManage={canManage}
                      canReport={canWrite && post && !isOwner}
                      onEdit={startEdit}
                      onDelete={remove}
                      deleteBusy={busyKey === 'delete'}
                      translateTarget={translateTarget}
                      translateNotice={translateNotice}
                      canTranslate={false}
                    />
                  ) : null}
                >
                  {canManage && editing && (
                    <form className="inline-edit" onSubmit={save}>
                      <Field as="textarea" rows={4} label={t('posts.postContent')} value={form.postContent} maxLength={500} onChange={(e) => setForm({ ...form, postContent: e.target.value })} error={errors.postContent} required />
                      <Field label={t('posts.mediaUrl')} value={form.mediaUrl} maxLength={2048} onChange={(e) => setForm({ ...form, mediaUrl: e.target.value })} error={errors.mediaUrl} />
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
      <ShareDialog
        open={!!sharePost}
        onClose={() => setSharePost(null)}
        onSubmit={submitShare}
        busy={sharePost != null && engagement.busyId != null && String(engagement.busyId) === String(sharePost.id)}
      />
    </>
  );
}

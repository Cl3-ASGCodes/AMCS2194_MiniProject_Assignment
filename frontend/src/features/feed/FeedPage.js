import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { feed, posts } from '../../api/modules';
import { hasRole, useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';
import InfiniteList from '../../components/InfiniteList';
import PageState from '../../components/PageState';
import { useToast } from '../../components/Toast';
import { InlineAlert, PageHeader, PostCard, StatusBadge, StatusLine, Tabs } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import CommentModal from './CommentModal';
import PostComposer from './PostComposer';
import PostMenu from './PostMenu';
import ShareDialog from './ShareDialog';
import TranslateButton from './TranslateButton';
import useEngagementControls, { EngagementNotice } from './engagement';
import { renderPostContent } from './hashtags';

const LIMIT = 20;
const HASHTAG = /#[\p{L}\p{N}_]+/gu;
const TRANSLATION_TARGETS = new Set(['en', 'zh', 'ja', 'id']);
const EMPTY_EDIT = { postContent: '', mediaUrl: '' };

const unwrapData = (result) => (result?.data !== undefined ? result.data : result);

const roleOf = (value, role, contextRole) => {
  if (typeof contextRole === 'function') {
    const result = contextRole(role);
    if (typeof result === 'boolean') return result;
  }
  return typeof hasRole === 'function' ? hasRole(value, role) : false;
};

const dedupeItems = (items) => {
  const seen = new Set();
  return items.filter((item) => {
    const value = item?.post || item?.ad || item;
    if (!value) return false;
    const key = `${item?.type || (item?.post ? 'post' : 'item')}:${value.id ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export default function FeedPage() {
  const { t, i18n } = useTranslation();
  const { user, hasRole: canRole } = useAuth();
  const { notify } = useToast();
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [edit, setEdit] = useState(EMPTY_EDIT);
  const [editMediaOriginal, setEditMediaOriginal] = useState('');
  const [editErrors, setEditErrors] = useState({});
  const [editError, setEditError] = useState('');
  const [busyKey, setBusyKey] = useState('');
  const engagement = useEngagementControls();
  const [sharePost, setSharePost] = useState(null);

  const loaders = useMemo(() => ({
    items: (params, { signal }) => feed.list(params, { signal }),
  }), []);
  const params = useMemo(() => ({
    items: {
      ...(sort === 'relevance' ? { sort } : {}),
      ...(sort === 'following' && user ? { following: 1 } : {}),
      page,
      limit: LIMIT,
    },
  }), [sort, page, user]);
  const { sections, retry } = useAsyncSections(loaders, params);
  const section = sections.items;

  useEffect(() => {
    if (!section.data) return;
    setItems((current) => dedupeItems(page === 1 ? section.data : [...current, ...section.data]));
  }, [section.data, page]);

  const language = String(i18n.language || 'en').split('-')[0];
  const translateTarget = TRANSLATION_TARGETS.has(language) ? language : 'en';
  const translateNotice = TRANSLATION_TARGETS.has(language)
    ? null
    : `${t('posts.translationUnsupported')} ${t('posts.translateToEnglish')}`;
  const canWrite = !!user && user.accountStatus === 'active';
  const loadingMore = !!section.loading && page > 1 && items.length > 0;
  const trendingTags = useMemo(() => {
    const counts = new Map();
    items.forEach((item) => {
      const content = item?.post?.postContent || item?.postContent;
      if (typeof content !== 'string') return;
      for (const match of content.matchAll(HASHTAG)) counts.set(match[0], (counts.get(match[0]) || 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([tag]) => tag);
  }, [items]);

  const changeSort = (next) => {
    if (next === sort) return;
    setSort(next);
    setPage(1);
    setItems([]);
    setEditingId(null);
  };

  const refresh = () => {
    setItems([]);
    setEditingId(null);
    setPage(1);
    if (page === 1) retry('items');
  };

  const openShare = (post) => {
    if (!engagement.gate.canEngage || post?.id == null) return;
    setSharePost(post);
  };

  const submitShare = async (comment) => {
    if (!sharePost) return;
    const ok = await engagement.share(sharePost, comment);
    if (ok) setSharePost(null);
  };

  const prependCreated = (created) => {
    const post = unwrapData(created);
    if (!post || post.id == null) return;
    setEditingId(null);
    setItems((current) => dedupeItems([{ type: 'post', id: post.id, post }, ...current]));
  };

  const loadMore = () => {
    if (section.loading || !section.meta?.hasMore || loadingMore) return;
    setPage((current) => current + 1);
  };

  const canManage = (post) => canWrite && (
    String(user?.id) === String(post?.authorId)
    || roleOf(user, 'moderator', canRole)
    || roleOf(user, 'admin', canRole)
  );
  const canReport = (post) => canWrite && post?.id != null && String(user?.id) !== String(post?.authorId);

  const startEdit = (post) => {
    setEditingId(post.id);
    setEdit({ postContent: post.postContent || '', mediaUrl: post.mediaUrl || '' });
    setEditMediaOriginal(post.mediaUrl || '');
    setEditErrors({});
    setEditError('');
  };

  const applyPostUpdate = (next) => {
    const value = unwrapData(next);
    setItems((current) => current.map((item) => {
      const post = item?.post || item;
      if (String(post?.id) !== String(value?.id)) return item;
      const merged = { ...post, ...value };
      return item?.post ? { ...item, post: merged } : merged;
    }));
  };

  const saveEdit = async (event) => {
    event.preventDefault();
    if (editingId == null) return;
    setBusyKey(`edit:${editingId}`);
    setEditErrors({});
    setEditError('');
    try {
      // post.mediaUrl here is the serializer's signed URL; resubmitting it
      // unchanged can exceed limits — omit mediaUrl unless it was changed.
      const payload = { postContent: edit.postContent };
      if ((edit.mediaUrl || '') !== editMediaOriginal) payload.mediaUrl = edit.mediaUrl || null;
      const updated = await posts.update(editingId, payload);
      applyPostUpdate(updated);
      setEditingId(null);
      notify(t('posts.updated'), 'success');
    } catch (err) {
      setEditErrors(fieldErrors(err));
      setEditError(errorMessage(err));
      notify(t('posts.updateFailed'), 'error');
    } finally {
      setBusyKey('');
    }
  };

  const remove = async (id) => {
    setBusyKey(`delete:${id}`);
    try {
      await posts.remove(id);
      notify(t('posts.deleted'), 'success');
      refresh();
    } catch (err) {
      notify(`${t('posts.deleteFailed')}: ${errorMessage(err)}`, 'error');
    } finally {
      setBusyKey('');
    }
  };

  const renderItem = (item, index) => {
    if (item?.type === 'post' || item?.post) {
      const post = item.post || item;
      return (
        <PostCard
          key={`post-${post?.id || index}`}
          {...engagement.controls(post)}
          onShare={openShare}
          badge={t('feed.postLabel')}
          authorLabel={t('posts.author')}
          mediaLabel={t('posts.mediaUrl')}
          mediaAlt={t('posts.mediaAlt')}
          content={renderPostContent(post?.postContent)}
          translation={canTranslatePost(post) ? (
            <TranslateButton post={post} target={translateTarget} notice={translateNotice} />
          ) : null}
          viewLabel={t('ux.viewPost')}
          detailTo={post?.id != null ? `/posts/${post.id}` : undefined}
          actions={(
            <PostMenu
              post={post}
              canManage={canManage(post)}
              canReport={canReport(post)}
              onEdit={() => startEdit(post)}
              onDelete={() => remove(post.id)}
              deleteBusy={busyKey === `delete:${post.id}`}
              translateTarget={translateTarget}
              translateNotice={translateNotice}
              canTranslate={false}
            />
          )}
        >
          {editingId === post.id && (
            <form className="inline-edit" onSubmit={saveEdit}>
              <Field
                as="textarea"
                rows={3}
                label={t('posts.postContent')}
                value={edit.postContent}
                maxLength={500}
                onChange={(event) => setEdit({ ...edit, postContent: event.target.value })}
                error={editErrors.postContent}
                required
              />
              <Field
                label={t('posts.mediaUrl')}
                value={edit.mediaUrl}
                maxLength={2048}
                onChange={(event) => setEdit({ ...edit, mediaUrl: event.target.value })}
                error={editErrors.mediaUrl}
              />
              {editError && <InlineAlert tone="error">{editError}</InlineAlert>}
              <div className="actions">
                <button disabled={busyKey === `edit:${post.id}`}>
                  {busyKey === `edit:${post.id}` ? t('common.saving') : t('common.save')}
                </button>
                <button type="button" className="ghost" onClick={() => setEditingId(null)}>{t('common.cancel')}</button>
              </div>
            </form>
          )}
        </PostCard>
      );
    }
    if (item?.type === 'ad' || item?.ad) {
      const ad = item.ad || item;
      return (
        <article className="card sponsor-card" key={`ad-${ad?.id || index}`}>
          <StatusLine>
            <StatusBadge tone="info">{t('feed.adLabel')}</StatusBadge>
            <StatusBadge tone="success">{t('ux.statusActive')}</StatusBadge>
          </StatusLine>
          <h2>{ad?.adTitle}</h2>
          {ad?.adContent && <p className="muted clamp-two wrap-anywhere">{ad.adContent}</p>}
        </article>
      );
    }
    return null;
  };

  function canTranslatePost(post) {
    return canWrite && !post?.locked && post?.id != null && !!post?.postContent;
  }

  return (
    <>
      <PageHeader
        eyebrow={t('ux.discover')}
        title={t('feed.title')}
        description={!user ? t('feed.relevanceHint') : undefined}
        actions={(
          <Tabs
            label={t('feed.title')}
            value={sort}
            onChange={changeSort}
            tabs={[
              { value: 'newest', label: t('feed.sortNewest') },
              { value: 'relevance', label: t('feed.sortRelevant') },
              ...(user ? [{ value: 'following', label: t('social.following') }] : []),
            ]}
          />
        )}
      />
      <EngagementNotice gate={engagement.gate} notice={engagement.notice} />
      {canWrite ? (
        <PostComposer compact onCreated={prependCreated} />
      ) : (
        <div className="card signin-prompt">
          <span>{t('ux.signInToPost')}</span>
          <Link className="btn" to="/login">{t('nav.login')}</Link>
        </div>
      )}
      <div className="feed-layout">
        <div className="feed-main">
          <PageState
            loading={section.loading && items.length === 0}
            skeleton
            error={section.error}
            empty={!section.loading && items.length === 0}
            emptyText={t('feed.empty')}
            onRetry={() => retry('items')}
          >
            {() => (
              <InfiniteList
                items={items}
                renderItem={renderItem}
                ariaLabel={t('feed.title')}
                hasMore={!!section.meta?.hasMore}
                loadingMore={loadingMore}
                onLoadMore={loadMore}
                loadMoreLabel={loadingMore ? t('common.loadingMore') : t('common.showMore')}
              />
            )}
          </PageState>
        </div>
        <aside className="feed-rail" aria-label={t('posts.hashtags')}>
          <div className="card">
            <p className="eyebrow">{t('ux.discover')}</p>
            <h2>{t('posts.trendingHashtags')}</h2>
            {trendingTags.length ? (
              <div className="chip-row">
                {trendingTags.map((tag) => (
                  <Link className="chip" key={tag} to={`/posts?q=${encodeURIComponent(tag)}`}>{tag}</Link>
                ))}
              </div>
            ) : (
              <p className="muted">{t('posts.noHashtags')}</p>
            )}
          </div>
        </aside>
      </div>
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

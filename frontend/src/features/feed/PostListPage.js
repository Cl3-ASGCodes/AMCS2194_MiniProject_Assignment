import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { posts } from '../../api/modules';
import { hasRole, useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';
import InfiniteList from '../../components/InfiniteList';
import PageState from '../../components/PageState';
import { useToast } from '../../components/Toast';
import { InlineAlert, PageHeader, PostCard, Shelf } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import CommentModal from './CommentModal';
import PostComposer from './PostComposer';
import PostMenu from './PostMenu';
import ShareDialog from './ShareDialog';
import TranslateButton from './TranslateButton';
import useEngagementControls, { EngagementNotice } from './engagement';
import { renderPostContent } from './hashtags';

const LIMIT = 20;
const TRANSLATION_TARGETS = new Set(['en', 'zh', 'ja', 'id']);
const EMPTY_EDIT = { postContent: '', mediaUrl: '' };
const EMPTY_ROWS = [];

const unwrapData = (result) => (result?.data !== undefined ? result.data : result);

const roleOf = (value, role, contextRole) => {
  if (typeof contextRole === 'function') {
    const result = contextRole(role);
    if (typeof result === 'boolean') return result;
  }
  return typeof hasRole === 'function' ? hasRole(value, role) : false;
};

const dedupeRows = (rows) => {
  const seen = new Set();
  return rows.filter((row) => {
    if (!row || row.id == null || seen.has(String(row.id))) return false;
    seen.add(String(row.id));
    return true;
  });
};

export default function PostListPage() {
  const { t, i18n } = useTranslation();
  const { user, hasRole: canRole } = useAuth();
  const { notify } = useToast();
  const [searchParams] = useSearchParams();
  const authorIdParam = (searchParams.get('author') || searchParams.get('authorId') || '').replace(/^@+/, '');
  const isMine = authorIdParam === 'self';
  const authorId = isMine ? (user?.username || 'self') : authorIdParam;
  const q = searchParams.get('q') || '';
  const sort = searchParams.get('sort') || '';
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState(EMPTY_ROWS);
  const [editing, setEditing] = useState(null);
  const [edit, setEdit] = useState(EMPTY_EDIT);
  const [editMediaOriginal, setEditMediaOriginal] = useState('');
  const [editErrors, setEditErrors] = useState({});
  const [editError, setEditError] = useState('');
  const [busyKey, setBusyKey] = useState('');
  const engagement = useEngagementControls();
  const [sharePost, setSharePost] = useState(null);

  const loaders = useMemo(() => ({
    posts: (params, { signal }) => posts.list(params, { signal }),
  }), []);
  const params = useMemo(() => ({
    posts: {
      ...(authorId ? { author: authorId } : {}),
      ...(q ? { q } : {}),
      ...(sort === 'relevance' ? { sort } : {}),
      page,
      limit: LIMIT,
    },
  }), [authorId, q, sort, page]);
  const { sections, retry } = useAsyncSections(loaders, params);
  const section = sections.posts;

  useEffect(() => { setPage(1); }, [authorId, q, sort]);

  useEffect(() => {
    if (!section.data) return;
    setRows((current) => dedupeRows(page === 1 ? section.data : [...current, ...section.data]));
  }, [section.data, page]);

  const language = String(i18n.language || 'en').split('-')[0];
  const translateTarget = TRANSLATION_TARGETS.has(language) ? language : 'en';
  const translateNotice = TRANSLATION_TARGETS.has(language)
    ? null
    : `${t('posts.translationUnsupported')} ${t('posts.translateToEnglish')}`;
  const canWrite = !!user && user.accountStatus === 'active';
  const loadingMore = !!section.loading && page > 1 && rows.length > 0;
  const canManage = (row) => canWrite && (
    String(row?.authorId) === String(user?.id)
    || roleOf(user, 'moderator', canRole)
    || roleOf(user, 'admin', canRole)
  );
  const canReport = (row) => canWrite && row?.id != null && String(user?.id) !== String(row?.authorId);
  const canTranslate = (row) => canWrite && !row?.locked && row?.id != null && !!row?.postContent;

  const refresh = () => {
    setRows(EMPTY_ROWS);
    setEditing(null);
    setPage(1);
    if (page === 1) retry('posts');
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
    const row = unwrapData(created);
    if (!row || row.id == null) return;
    setEditing(null);
    setRows((current) => dedupeRows([row, ...current]));
  };

  const loadMore = () => {
    if (section.loading || !section.meta?.hasMore || loadingMore) return;
    setPage((current) => current + 1);
  };

  const startEdit = (row) => {
    setEditing(row.id);
    setEdit({ postContent: row.postContent || '', mediaUrl: row.mediaUrl || '' });
    setEditMediaOriginal(row.mediaUrl || '');
    setEditErrors({});
    setEditError('');
  };

  const applyRowUpdate = (next) => {
    const value = unwrapData(next);
    setRows((current) => current.map((row) => (
      String(row?.id) === String(value?.id) ? { ...row, ...value } : row
    )));
  };

  const saveEdit = async (event) => {
    event.preventDefault();
    if (editing == null) return;
    setBusyKey(`edit:${editing}`);
    setEditErrors({});
    setEditError('');
    try {
      // row.mediaUrl is the serializer's signed URL; omit it when unchanged.
      const payload = { postContent: edit.postContent };
      if ((edit.mediaUrl || '') !== editMediaOriginal) payload.mediaUrl = edit.mediaUrl || null;
      const updated = await posts.update(editing, payload);
      applyRowUpdate(updated);
      setEditing(null);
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
      if (editing === id) setEditing(null);
      notify(t('posts.deleted'), 'success');
      refresh();
    } catch (err) {
      notify(`${t('posts.deleteFailed')}: ${errorMessage(err)}`, 'error');
    } finally {
      setBusyKey('');
    }
  };

  const renderItem = (row, index) => (
    <PostCard
      key={row?.id || index}
      {...engagement.controls(row)}
      onShare={openShare}
      authorLabel={t('posts.author')}
      mediaLabel={t('posts.mediaUrl')}
      mediaAlt={t('posts.mediaAlt')}
      content={renderPostContent(row?.postContent)}
      translation={canTranslate(row) ? (
        <TranslateButton post={row} target={translateTarget} notice={translateNotice} />
      ) : null}
      viewLabel={t('ux.viewPost')}
      detailTo={`/posts/${row?.id}`}
      actions={editing !== row?.id ? (
        <PostMenu
          post={row}
          canManage={canManage(row)}
          canReport={canReport(row)}
          onEdit={() => startEdit(row)}
          onDelete={() => remove(row.id)}
          deleteBusy={busyKey === `delete:${row?.id}`}
          translateTarget={translateTarget}
          translateNotice={translateNotice}
          canTranslate={false}
        />
      ) : null}
    >
      {canManage(row) && editing === row.id && (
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
            <button disabled={busyKey === `edit:${row.id}`}>
              {busyKey === `edit:${row.id}` ? t('common.saving') : t('common.save')}
            </button>
            <button type="button" className="ghost" disabled={busyKey === `edit:${row.id}`} onClick={() => setEditing(null)}>
              {t('common.cancel')}
            </button>
          </div>
        </form>
      )}
    </PostCard>
  );

  return (
    <>
      <PageHeader
        eyebrow={t('ux.community')}
        title={t('posts.title')}
        description={t('ux.homeText')}
        actions={(
          <>
            {isMine && <Link className="chip active" to="/posts">{t('social.myPosts', 'My Posts')}</Link>}
            {q ? <Link className="chip" to="/posts">{t('common.reset')}: {q}</Link> : null}
          </>
        )}
      />
      {editError && !editing && <InlineAlert tone="error">{editError}</InlineAlert>}
      <EngagementNotice gate={engagement.gate} notice={engagement.notice} />
      {canWrite ? (
        <PostComposer onCreated={prependCreated} />
      ) : (
        <div className="card signin-prompt">
          <span>{t('ux.signInToPost')}</span>
          <Link className="btn" to="/login">{t('nav.login')}</Link>
        </div>
      )}
      <Shelf title={t('posts.title')}>
        <PageState
          loading={section.loading && rows.length === 0}
          skeleton
          error={section.error}
          empty={!section.loading && rows.length === 0}
          emptyText={q ? t('common.empty') : t('posts.empty')}
          onRetry={() => retry('posts')}
        >
          {() => (
            <InfiniteList
              items={rows}
              renderItem={renderItem}
              ariaLabel={t('posts.title')}
              hasMore={!!section.meta?.hasMore}
              loadingMore={loadingMore}
              onLoadMore={loadMore}
              loadMoreLabel={loadingMore ? t('common.loadingMore') : t('common.showMore')}
            />
          )}
        </PageState>
      </Shelf>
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

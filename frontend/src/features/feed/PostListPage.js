import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { posts } from '../../api/modules';
import { hasRole, useAuth } from '../../auth/AuthContext';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { InlineAlert, PageHeader, PostCard, Shelf, translatedLabel } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import ReportForm from '../moderation/ReportForm';
import CommentModal from './CommentModal';
import useEngagementControls, { EngagementNotice } from './engagement';

const LIMIT = 20;
const EMPTY_FORM = { postContent: '', mediaUrl: '', contentId: '', artworkId: '', requiredTierId: '' };
const EMPTY_EDIT = { postContent: '', mediaUrl: '' };
const EMPTY_ROWS = [];

export default function PostListPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const authorId = searchParams.get('authorId') || '';
  const sort = searchParams.get('sort') || '';
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [msg, setMsg] = useState('');
  const [busyKey, setBusyKey] = useState('');
  const [editedRows, setEditedRows] = useState({});
  const [editing, setEditing] = useState(null);
  const [edit, setEdit] = useState(EMPTY_EDIT);
  const [editErrors, setEditErrors] = useState({});
  const [editError, setEditError] = useState('');
  const [rowError, setRowError] = useState('');

  const loaders = useMemo(() => ({
    posts: (params, { signal }) => posts.list(params, { signal }),
  }), []);
  const params = useMemo(() => ({
    posts: {
      ...(authorId ? { authorId } : {}),
      ...(sort === 'relevance' ? { sort } : {}),
      page,
      limit: LIMIT,
    },
  }), [authorId, sort, page]);
  const { sections, retry } = useAsyncSections(loaders, params);
  const section = sections.posts;
  const rows = (section.data || EMPTY_ROWS).map((row) => (editedRows[row.id] ? { ...row, ...editedRows[row.id] } : row));
  const engagement = useEngagementControls();

  const canWrite = !!user && user.accountStatus === 'active';
  const canManage = (row) => canWrite && (String(row.authorId) === String(user.id) || hasRole(user, 'moderator') || hasRole(user, 'admin'));

  const refresh = () => {
    setEditedRows({});
    setPage(1);
    if (page === 1) retry('posts');
  };

  const create = async (e) => {
    e.preventDefault();
    setBusyKey('create');
    setMsg('');
    setFormError('');
    setErrors({});
    try {
      await posts.create({
        postContent: form.postContent,
        mediaUrl: form.mediaUrl || undefined,
        ...(form.contentId ? { contentId: Number(form.contentId) } : {}),
        ...(form.artworkId ? { artworkId: Number(form.artworkId) } : {}),
        ...(form.requiredTierId ? { requiredTierId: Number(form.requiredTierId) } : {}),
      });
      setForm(EMPTY_FORM);
      setMsg(t('posts.created'));
      refresh();
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
    } finally {
      setBusyKey('');
    }
  };

  const startEdit = (row) => {
    setEditing(row.id);
    setEdit({ postContent: row.postContent || '', mediaUrl: row.mediaUrl || '' });
    setEditErrors({});
    setEditError('');
    setMsg('');
    setRowError('');
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    setBusyKey(`edit:${editing}`);
    setEditErrors({});
    setEditError('');
    setMsg('');
    try {
      const updated = await posts.update(editing, { postContent: edit.postContent, mediaUrl: edit.mediaUrl || null });
      const next = updated?.data !== undefined ? updated.data : updated;
      setEditedRows((current) => ({ ...current, [editing]: next }));
      setEditing(null);
      setMsg(t('posts.updated'));
    } catch (err) {
      setEditErrors(fieldErrors(err));
      setEditError(errorMessage(err));
    } finally {
      setBusyKey('');
    }
  };

  const remove = async (id) => {
    setBusyKey(`delete:${id}`);
    setMsg('');
    setRowError('');
    try {
      await posts.remove(id);
      if (editing === id) setEditing(null);
      setMsg(t('posts.deleted'));
      refresh();
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusyKey('');
    }
  };

  return (
    <>
      <PageHeader
        eyebrow={t('ux.community')}
        title={t('posts.title')}
        description={t('ux.homeText')}
      />
      {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
      {rowError && <InlineAlert tone="error">{rowError}</InlineAlert>}
      <EngagementNotice gate={engagement.gate} notice={engagement.notice} />
      {!user && (
        <div className="card signin-prompt">
          <span>{t('ux.signInToPost')}</span>
          <Link className="btn" to="/login">{t('nav.login')}</Link>
        </div>
      )}
      {canWrite && (
        <form className="card composer-card" onSubmit={create}>
          <div className="shelf-head">
            <div>
              <p className="eyebrow">{t('ux.composer')}</p>
              <h2>{t('posts.composerTitle')}</h2>
            </div>
          </div>
          <Field as="textarea" rows={4} label={t('posts.postContent')} value={form.postContent} maxLength={500} onChange={(e) => setForm({ ...form, postContent: e.target.value })} error={errors.postContent} required />
          <Field label={t('posts.mediaUrl')} value={form.mediaUrl} maxLength={500} onChange={(e) => setForm({ ...form, mediaUrl: e.target.value })} error={errors.mediaUrl} />
          <details>
            <summary>{t('posts.advanced')}</summary>
            <Field label={t('posts.contentId')} type="number" value={form.contentId} onChange={(e) => setForm({ ...form, contentId: e.target.value })} error={errors.contentId} />
            <Field label={t('posts.artworkId')} type="number" value={form.artworkId} onChange={(e) => setForm({ ...form, artworkId: e.target.value })} error={errors.artworkId} />
            <Field label={translatedLabel(t, 'posts.requiredTierId', 'Required tier ID')} type="number" value={form.requiredTierId} onChange={(e) => setForm({ ...form, requiredTierId: e.target.value })} error={errors.requiredTierId} />
          </details>
          {formError && <InlineAlert tone="error">{formError}</InlineAlert>}
          <button disabled={busyKey === 'create'}>{busyKey === 'create' ? t('common.saving') : t('posts.create')}</button>
        </form>
      )}
      <Shelf title={t('posts.title')}>
        <PageState
          loading={section.loading}
          error={section.error}
          empty={!rows.length}
          emptyText={t('posts.empty')}
          onRetry={() => retry('posts')}
        >
          {() => (
            <>
              <div className="feed-list feed-card">
                {rows.map((row) => (
                  <PostCard
                    key={row.id}
                    {...engagement.controls(row)}
                    authorLabel={t('posts.author')}
                    mediaLabel={t('posts.mediaUrl')}
                    viewLabel={t('ux.viewPost')}
                    detailTo={`/posts/${row.id}`}
                    actions={editing !== row.id ? (
                      <>
                        {canManage(row) && (
                          <>
                            <button type="button" className="link" onClick={() => startEdit(row)}>{t('posts.edit')}</button>
                            <ConfirmButton onClick={() => remove(row.id)} message={t('posts.confirmDelete')} disabled={busyKey === `delete:${row.id}`}>{t('posts.delete')}</ConfirmButton>
                          </>
                        )}
                        {canWrite && String(row.authorId) !== String(user.id) && (
                          <ReportForm targetType="feed_post" targetId={row.id} />
                        )}
                      </>
                    ) : null}
                  >
                    {canManage(row) && editing === row.id && (
                      <form className="inline-edit" onSubmit={saveEdit}>
                        <Field as="textarea" rows={3} label={t('posts.postContent')} value={edit.postContent} maxLength={500} onChange={(e) => setEdit({ ...edit, postContent: e.target.value })} error={editErrors.postContent} required />
                        <Field label={t('posts.mediaUrl')} value={edit.mediaUrl} maxLength={500} onChange={(e) => setEdit({ ...edit, mediaUrl: e.target.value })} error={editErrors.mediaUrl} />
                        {editError && <InlineAlert tone="error">{editError}</InlineAlert>}
                        <div className="actions">
                          <button disabled={busyKey === `edit:${row.id}`}>{busyKey === `edit:${row.id}` ? t('common.saving') : t('common.save')}</button>
                          <button type="button" className="ghost" disabled={busyKey === `edit:${row.id}`} onClick={() => setEditing(null)}>{t('common.cancel')}</button>
                        </div>
                      </form>
                    )}
                  </PostCard>
                ))}
              </div>
              <Pagination meta={section.meta} onChange={(next) => setPage(next.page)} />
            </>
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
    </>
  );
}

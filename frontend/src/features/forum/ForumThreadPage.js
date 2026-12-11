import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import DOMPurify from 'dompurify';
import { errorMessage, fieldErrors } from '../../api/client';
import { forum } from '../../api/modules';
import { hasRole, useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { AuthorLink, ConfirmDialog, formatDate, InlineAlert, LimitedText, Modal, PageHeader, StatusBadge, StatusDialog } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import useResponsivePageSize from '../../hooks/useResponsivePageSize';
import ReportLink from '../moderation/ReportLink';

const EMPTY_ROWS = [];

export default function ForumThreadPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [dialog, setDialog] = useState(null);
  const [form, setForm] = useState({ categoryId: '', title: '', threadBody: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [status, setStatus] = useState(null);
  const [busyKey, setBusyKey] = useState('');
  const [editedThread, setEditedThread] = useState({ id: null, value: null });
  const [replyPage, setReplyPage] = useState(1);
  const limit = useResponsivePageSize({
    fixedColumns: 1,
    itemHeight: 200,
    gap: 16,
    minRows: 2,
    maxRows: 6,
    min: 6,
    max: 40,
  });
  const [replies, setReplies] = useState(EMPTY_ROWS);
  const [repliesMeta, setRepliesMeta] = useState(null);
  const [repliesLoading, setRepliesLoading] = useState(false);
  const [repliesError, setRepliesError] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [replyParentId, setReplyParentId] = useState(null);
  const [replyErrors, setReplyErrors] = useState({});
  const [replyError, setReplyError] = useState('');

  const loaders = useMemo(() => ({
    thread: (params, { signal }) => forum.getThread(params, { signal }),
    categories: (params, { signal }) => forum.listCategories(params, { signal }),
  }), []);
  const params = useMemo(() => ({
    thread: id,
    categories: { page: 1, limit: 100 },
  }), [id]);
  const { sections, retry } = useAsyncSections(loaders, params);
  const threadSection = sections.thread;
  const categorySection = sections.categories;
  const categories = categorySection.data || EMPTY_ROWS;
  const thread = editedThread.id === id ? editedThread.value : threadSection.data;

  const canWrite = !!user && user.accountStatus === 'active';
  const canModerate = ['admin', 'moderator', 'post_moderator', 'forum_moderator', 'forum_owner'].some((role) => hasRole(user, role));
  const canManage = !!thread && canWrite && (String(thread?.creatorId) === String(user.id) || canModerate);
  const categoryName = thread
    ? (categories.find((category) => String(category.id) === String(thread?.categoryId))?.categoryName || thread?.categoryId)
    : '';
  const date = formatDate(thread?.createdAt, i18n.language);
  const threadLocked = !!thread?.isLocked;
  const rootReplies = replies.filter((reply) => reply.parentId == null);
  const childrenByParent = replies.reduce((map, reply) => {
    if (reply.parentId == null) return map;
    const key = String(reply.parentId);
    map[key] = [...(map[key] || []), reply];
    return map;
  }, {});
  const isOwnReply = (reply) => !!user && [reply?.userId, reply?.authorId, reply?.author?.id]
    .some((value) => value != null && String(value) === String(user.id));

  const loadReplies = useCallback(async () => {
    if (!id || !thread) return;
    setRepliesLoading(true);
    setRepliesError('');
    try {
      const result = await forum.listReplies(id, { page: replyPage, limit });
      const values = result?.data !== undefined ? result.data : result;
      setReplies(Array.isArray(values) ? values : EMPTY_ROWS);
      setRepliesMeta(result?.meta ?? null);
    } catch (err) {
      setRepliesError(errorMessage(err));
    } finally {
      setRepliesLoading(false);
    }
  }, [id, replyPage, limit, thread]);

  useEffect(() => {
    loadReplies();
  }, [loadReplies]);

  const closeDialog = () => {
    setDialog(null);
    setReplyParentId(null);
  };
  const showStatus = (message, tone = 'success') => setStatus({ title: t('forum.statusTitle'), message, tone });

  const startEdit = () => {
    setForm({ categoryId: String(thread?.categoryId || ''), title: thread?.title || '', threadBody: thread?.threadBody || '' });
    setErrors({});
    setFormError('');
    setDialog({ type: 'edit' });
  };

  const save = async (e) => {
    e.preventDefault();
    setBusyKey('save');
    setFormError('');
    setErrors({});
    try {
      const updated = await forum.updateThread(id, { categoryId: Number(form.categoryId), title: form.title, threadBody: form.threadBody });
      const next = updated?.data !== undefined ? updated.data : updated;
      setEditedThread({ id, value: next });
      closeDialog();
      showStatus(t('forum.updated'));
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
    } finally {
      setBusyKey('');
    }
  };

  const remove = async () => {
    setBusyKey('delete');
    try {
      await forum.removeThread(id);
      nav('/forum/threads');
    } catch (err) {
      closeDialog();
      showStatus(errorMessage(err), 'error');
      setBusyKey('');
    }
  };

  const openModerate = (patch, action, label) => {
    setFormError('');
    setDialog({ type: 'moderate', patch, action, label });
  };

  const moderate = async () => {
    setBusyKey(`moderate:${dialog?.action}`);
    try {
      const result = await forum.moderateThread(id, dialog.patch);
      const next = result?.data !== undefined ? result.data : result;
      setEditedThread({ id, value: next });
      closeDialog();
      showStatus(t('forum.threadUpdated'));
    } catch (err) {
      closeDialog();
      showStatus(errorMessage(err), 'error');
    } finally {
      setBusyKey('');
    }
  };

  const openReply = (parentId = null) => {
    if (threadLocked) return;
    setReplyBody('');
    setReplyParentId(parentId);
    setReplyErrors({});
    setReplyError('');
    setDialog({ type: 'reply', parentId });
  };

  const submitReply = async (e) => {
    e.preventDefault();
    if (threadLocked) return;
    setBusyKey('reply');
    setReplyErrors({});
    setReplyError('');
    try {
      const result = await forum.createReply(id, {
        body: replyBody,
        ...(replyParentId != null && { parentId: replyParentId }),
      });
      const created = result?.data !== undefined ? result.data : result;
      setReplies((current) => [...current.filter((reply) => String(reply.id) !== String(created?.id)), created]);
      setReplyBody('');
      closeDialog();
      showStatus(t('social.replyCreated'));
    } catch (err) {
      setReplyErrors(fieldErrors(err));
      setReplyError(errorMessage(err));
    } finally {
      setBusyKey('');
    }
  };

  const requestReplyDelete = (reply) => setDialog({ type: 'replyDelete', id: reply.id });

  const removeReply = async () => {
    const replyId = dialog?.id;
    setBusyKey(`replyDelete:${replyId}`);
    try {
      await forum.removeReply(id, replyId);
      const removedIds = [String(replyId), ...(childrenByParent[String(replyId)] || []).map((reply) => String(reply.id))];
      setReplies((current) => current.filter((reply) => !removedIds.includes(String(reply.id))));
      closeDialog();
      showStatus(t('forum.deleted'));
    } catch (err) {
      closeDialog();
      showStatus(errorMessage(err), 'error');
    } finally {
      setBusyKey('');
    }
  };

  const renderReply = (reply, nested = false) => {
    const replyDate = formatDate(reply.createdAt, i18n.language);
    const parent = nested ? replies.find((row) => String(row.id) === String(reply.parentId)) : null;
    return (
      <article className={`reply-card${nested ? ' nested' : ''}`} key={reply.id}>
        <div className="thread-meta">
          <AuthorLink author={reply.author} authorId={reply.author?.id || reply.userId} compact />
          {parent && <span>{t('forum.inReplyTo')} {parent.author?.username || parent.authorId || parent.userId}</span>}
          {replyDate && <span>{replyDate}</span>}
        </div>
        <p className="wrap-anywhere">{reply.body}</p>
        <div className="actions">
          {canWrite && !threadLocked && !nested && (
            <button type="button" className="ghost" onClick={() => openReply(reply.id)}>{t('forum.replyTo')}</button>
          )}
          {isOwnReply(reply) && (
            <button type="button" className="ghost" onClick={() => requestReplyDelete(reply)}>{t('common.delete')}</button>
          )}
        </div>
      </article>
    );
  };

  return (
    <>
      <PageHeader
        eyebrow={t('ux.community')}
        title={t('forum.threadDetailTitle')}
        actions={<Link className="btn ghost" to="/forum/threads">{t('common.back')}</Link>}
      />
      {categorySection.loading && <p className="muted" role="status">{t('common.loading')}</p>}
      {categorySection.error && (
        <InlineAlert tone="error">
          {categorySection.error}{' '}
          <button type="button" className="link" onClick={() => retry('categories')}>{t('common.retry')}</button>
        </InlineAlert>
      )}
      <section className="card">
        <PageState
          loading={threadSection.loading}
          error={threadSection.error}
          empty={!thread}
          onRetry={() => retry('thread')}
        >
          {() => (
            <article className="thread-card thread-detail-card">
              <h2><LimitedText>{thread?.title}</LimitedText></h2>
              <div className="thread-meta">
                <AuthorLink author={thread?.author} authorId={thread?.creatorId} compact />
                <StatusBadge tone="info">{t('forum.category')}: <LimitedText>{categoryName}</LimitedText></StatusBadge>
                {thread?.moderationStatus && thread?.moderationStatus !== 'visible' && (
                  <StatusBadge tone={thread?.moderationStatus === 'removed' ? 'error' : 'warning'}>
                    {t(`forum.postStatus.${thread?.moderationStatus}`)}
                  </StatusBadge>
                )}
                {date && <span>{date}</span>}
                {thread?.isPinned && <StatusBadge tone="warning">{t('forum.pinned')}</StatusBadge>}
                {threadLocked && <StatusBadge tone="neutral">{t('forum.locked')}</StatusBadge>}
                {canWrite && thread && String(thread?.creatorId) !== String(user.id) && (
                  <ReportLink
                    targetType="forum_thread"
                    targetId={thread?.id}
                    reportedUser={thread?.author?.username}
                    reportedUserId={thread?.creatorId}
                    ownerId={thread?.creatorId}
                    className="link"
                  />
                )}
              </div>
              <div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(thread?.threadBody || '') }} />
              {canManage && (
                <div className="actions">
                  <button type="button" className="ghost" onClick={startEdit}>{t('forum.editThread')}</button>
                  <button type="button" className="ghost" onClick={() => setDialog({ type: 'delete' })}>{t('forum.deleteThread')}</button>
                  {canModerate && (
                    <>
                      <button
                        type="button"
                        className="ghost"
                        onClick={() => openModerate({ isPinned: !thread?.isPinned }, 'pin', thread?.isPinned ? t('forum.unpin') : t('forum.pin'))}
                      >
                        {thread?.isPinned ? t('forum.unpin') : t('forum.pin')}
                      </button>
                      <button
                        type="button"
                        className="ghost"
                        onClick={() => openModerate({ isLocked: !thread?.isLocked }, 'lock', thread?.isLocked ? t('forum.unlock') : t('forum.lock'))}
                      >
                        {thread?.isLocked ? t('forum.unlock') : t('forum.lock')}
                      </button>
                      <button
                        type="button"
                        className="ghost"
                        onClick={() => openModerate(
                          { moderationStatus: thread?.moderationStatus === 'hidden' ? 'visible' : 'hidden' },
                          'status',
                          thread?.moderationStatus === 'hidden' ? t('forum.show') : t('forum.hide'),
                        )}
                      >
                        {thread?.moderationStatus === 'hidden' ? t('forum.show') : t('forum.hide')}
                      </button>
                      <button
                        type="button"
                        className="ghost"
                        onClick={() => openModerate({ moderationStatus: 'removed' }, 'remove', t('forum.remove'))}
                      >
                        {t('forum.remove')}
                      </button>
                    </>
                  )}
                </div>
              )}
            </article>
          )}
        </PageState>
      </section>

      {thread && (
        <section className="card reply-panel">
          <div className="actions">
            <h2>{t('social.replies')}</h2>
            {canWrite && (
              <button type="button" disabled={threadLocked} onClick={() => openReply()}>
                {t('social.reply')}
              </button>
            )}
          </div>
          {threadLocked && <InlineAlert tone="warning">{t('forum.lockedNotice')}</InlineAlert>}
          {repliesLoading && <p className="muted" role="status">{t('common.loading')}</p>}
          {repliesError && <InlineAlert tone="error">{repliesError}</InlineAlert>}
          {!repliesLoading && !repliesError && !replies.length && <p className="muted">{t('social.noComments')}</p>}
          {rootReplies.map((reply) => (
            <div className="reply-group" key={reply.id}>
              {renderReply(reply)}
              {(childrenByParent[String(reply.id)] || []).map((child) => renderReply(child, true))}
            </div>
          ))}
          <Pagination meta={repliesMeta} onChange={(next) => setReplyPage(next.page)} />
        </section>
      )}

      <Modal
        open={dialog?.type === 'edit'}
        onClose={closeDialog}
        title={t('forum.editThread')}
        closeLabel={t('common.close')}
        size="wide"
      >
        <form onSubmit={save}>
          <Field as="select" label={t('forum.category')} value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} error={errors.categoryId} required disabled={categorySection.loading}>
            <option value="">{t('forum.category')}</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.categoryName}</option>)}
          </Field>
          <Field label={t('forum.titleField')} value={form.title} maxLength={255} onChange={(e) => setForm({ ...form, title: e.target.value })} error={errors.title} required />
          <Field as="textarea" rows={8} label={t('forum.body')} value={form.threadBody} onChange={(e) => setForm({ ...form, threadBody: e.target.value })} error={errors.threadBody} required />
          {formError && <InlineAlert tone="error">{formError}</InlineAlert>}
          <div className="actions">
            <button disabled={busyKey === 'save'}>{busyKey === 'save' ? t('common.saving') : t('common.save')}</button>
            <button type="button" className="ghost" disabled={busyKey === 'save'} onClick={closeDialog}>{t('common.cancel')}</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={dialog?.type === 'reply'}
        onClose={closeDialog}
        title={replyParentId != null ? t('forum.replyTo') : t('social.reply')}
        closeLabel={t('common.close')}
        size="wide"
      >
        <form onSubmit={submitReply}>
          <Field as="textarea" rows={5} label={t('forum.body')} value={replyBody} onChange={(e) => setReplyBody(e.target.value)} error={replyErrors.body} required />
          {replyError && <InlineAlert tone="error">{replyError}</InlineAlert>}
          <div className="actions">
            <button disabled={busyKey === 'reply'}>{busyKey === 'reply' ? t('common.sending') : t('social.reply')}</button>
            <button type="button" className="ghost" disabled={busyKey === 'reply'} onClick={closeDialog}>{t('common.cancel')}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={dialog?.type === 'delete'}
        onClose={closeDialog}
        onConfirm={remove}
        title={t('forum.deleteThread')}
        message={t('forum.confirmDelete')}
        confirmLabel={t('common.delete')}
        tone="error"
        busy={busyKey === 'delete'}
      />
      <ConfirmDialog
        open={dialog?.type === 'moderate'}
        onClose={closeDialog}
        onConfirm={moderate}
        title={dialog?.label || t('forum.threadUpdated')}
        message={dialog?.label ? `${dialog.label} ${t('forum.confirmAction')}` : t('forum.confirmAction')}
        confirmLabel={dialog?.label || t('common.confirm')}
        busy={busyKey === `moderate:${dialog?.action}`}
      />
      <ConfirmDialog
        open={dialog?.type === 'replyDelete'}
        onClose={closeDialog}
        onConfirm={removeReply}
        title={t('common.delete')}
        message={t('common.confirmDelete')}
        confirmLabel={t('common.delete')}
        tone="error"
        busy={busyKey === `replyDelete:${dialog?.id}`}
      />
      <StatusDialog
        open={Boolean(status)}
        onClose={() => setStatus(null)}
        title={status?.title || t('forum.statusTitle')}
        message={status?.message || ''}
        tone={status?.tone || 'info'}
      />
    </>
  );
}

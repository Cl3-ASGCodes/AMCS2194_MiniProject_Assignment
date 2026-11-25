import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { engagement } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';
import { AuthorLink, FormPartial, InlineAlert, StatusBadge } from '../../components/ui';
import { POST_TARGET_TYPE } from './engagement';

const LIMIT = 50;

const unwrapData = (result) => (result?.data !== undefined ? result.data : result);

const isOwn = (comment, user) => {
  const owner = comment?.userId ?? comment?.authorId ?? comment?.author?.id;
  return !!user && owner != null && String(owner) === String(user.id);
};

export default function CommentModal({ open, onClose, post, canEngage = false, onCreated, onDeleted }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [replyBody, setReplyBody] = useState('');
  const [busyKey, setBusyKey] = useState('');
  const targetId = post?.id;

  const load = useCallback(async ({ signal } = {}) => {
    if (!open || !canEngage || targetId == null) return;
    setLoading(true);
    setError('');
    try {
      const result = await engagement.comments({
        targetType: POST_TARGET_TYPE,
        targetId,
        page: 1,
        limit: LIMIT,
      }, { signal });
      const payload = unwrapData(result);
      const data = Array.isArray(payload) ? payload : payload?.data;
      setComments(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError') return;
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [canEngage, open, targetId]);

  useEffect(() => {
    if (!open) return undefined;
    setComments([]);
    setBody('');
    setReplyTo(null);
    setReplyBody('');
    setNotice('');
    const controller = new AbortController();
    load({ signal: controller.signal });
    return () => controller.abort();
  }, [load, open, targetId]);

  const parents = useMemo(() => comments.filter((comment) => comment?.parentId == null), [comments]);
  const repliesFor = (parentId) => comments.filter(
    (comment) => comment?.parentId != null && String(comment.parentId) === String(parentId),
  );

  const submit = async (event, parentId = null) => {
    event.preventDefault();
    if (!canEngage || targetId == null) return;
    const text = (parentId == null ? body : replyBody).trim();
    if (!text) return;
    const key = parentId == null ? 'comment' : `reply:${parentId}`;
    setBusyKey(key);
    setError('');
    setNotice('');
    try {
      const result = await engagement.createComment({
        targetType: POST_TARGET_TYPE,
        targetId,
        body: text,
        ...(parentId == null ? {} : { parentId }),
      });
      const created = unwrapData(result) || {};
      if (created?.id != null) {
        setComments((current) => [...current, { ...created, parentId: parentId ?? created.parentId ?? null }]);
      } else {
        await load();
      }
      if (parentId == null) {
        setBody('');
        setNotice(t('social.commentCreated'));
      } else {
        setReplyTo(null);
        setReplyBody('');
        setNotice(t('social.replyCreated'));
      }
      onCreated?.(created);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyKey('');
    }
  };

  const remove = async (comment) => {
    if (!canEngage || !isOwn(comment, user)) return;
    setBusyKey(`delete:${comment.id}`);
    setError('');
    setNotice('');
    try {
      await engagement.removeComment(comment.id);
      setComments((current) => current.filter((item) => (
        String(item.id) !== String(comment.id) && String(item.parentId) !== String(comment.id)
      )));
      if (replyTo != null && String(replyTo) === String(comment.id)) setReplyTo(null);
      onDeleted?.(comment);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyKey('');
    }
  };

  const renderComment = (comment, nested = false) => {
    const own = isOwn(comment, user);
    return (
      <article className={nested ? 'comment-item reply' : 'comment-item'} key={comment.id}>
        <div className="comment-head">
          <AuthorLink
            author={comment.author}
            authorId={comment.userId ?? comment.authorId}
            username={comment.author?.username}
            displayName={comment.author?.displayName || comment.author?.username}
            compact
          />
          {own && <StatusBadge tone="info">{t('ux.account')}</StatusBadge>}
        </div>
        <p className="wrap-anywhere">{comment.body}</p>
        <div className="actions">
          {canEngage && !nested && (
            <button
              type="button"
              className="link"
              onClick={() => {
                setReplyTo((current) => (current != null && String(current) === String(comment.id) ? null : comment.id));
                setReplyBody('');
              }}
            >
              {t('social.reply')}
            </button>
          )}
          {canEngage && own && (
            <button
              type="button"
              className="link"
              disabled={busyKey === `delete:${comment.id}`}
              onClick={() => remove(comment)}
            >
              {t('common.delete')}
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <FormPartial
      mode="popup"
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose?.();
      }}
      title={t('social.comments')}
      closeLabel={t('common.close')}
      size="narrow"
      hideInvoker
    >
      {!canEngage && (
        <InlineAlert tone="info">{t(user ? 'social.verifiedToEngage' : 'social.signInToEngage')}</InlineAlert>
      )}
      {notice && <InlineAlert tone="success">{notice}</InlineAlert>}
      {error && (
        <InlineAlert tone="error">
          {error}
          {' '}
          <button type="button" className="link" onClick={() => load()}>{t('common.retry')}</button>
        </InlineAlert>
      )}
      {loading && <p role="status" className="muted">{t('common.loading')}</p>}
      {!loading && !error && !parents.length && <p className="muted">{t('social.noComments')}</p>}
      <div className="comment-list">
        {parents.map((comment) => (
          <div className="comment-thread" key={comment.id}>
            {renderComment(comment)}
            {repliesFor(comment.id).map((reply) => renderComment(reply, true))}
            {canEngage && replyTo != null && String(replyTo) === String(comment.id) && (
              <form className="comment-composer" onSubmit={(event) => submit(event, comment.id)}>
                <Field
                  as="textarea"
                  rows={2}
                  label={t('social.reply')}
                  value={replyBody}
                  onChange={(event) => setReplyBody(event.target.value)}
                  maxLength={5000}
                  required
                />
                <button disabled={busyKey === `reply:${comment.id}`}>
                  {busyKey === `reply:${comment.id}` ? t('common.sending') : t('social.reply')}
                </button>
              </form>
            )}
          </div>
        ))}
      </div>
      {canEngage && (
        <form className="comment-composer" onSubmit={submit}>
          <Field
            as="textarea"
            rows={3}
            label={t('social.addComment')}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={5000}
            required
          />
          <button disabled={busyKey === 'comment'}>
            {busyKey === 'comment' ? t('common.sending') : t('social.comment')}
          </button>
        </form>
      )}
    </FormPartial>
  );
}

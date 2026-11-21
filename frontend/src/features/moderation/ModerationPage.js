import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { feed, moderation } from '../../api/modules';
import ConfirmButton from '../../components/ConfirmButton';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { ChipFilter, formatDate, InlineAlert, LimitedText, PageHeader, StatusBadge } from '../../components/ui';

const LIMIT = 20;
const STATUSES = ['', 'open', 'reviewing', 'resolved', 'dismissed'];
const REPORT_TONES = { open: 'warning', reviewing: 'info', resolved: 'success', dismissed: 'neutral' };
const POST_TONES = { visible: 'success', hidden: 'warning', removed: 'error' };

export default function ModerationPage() {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [reports, setReports] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [rowError, setRowError] = useState('');
  const [posts, setPosts] = useState([]);
  const [postError, setPostError] = useState('');
  const [moderators, setModerators] = useState([]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await moderation.listReports({ ...(status ? { status } : {}), page, limit: LIMIT });
      setReports(result.data || []);
      setMeta(result.meta || null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [status, page]);

  useEffect(() => { loadReports(); }, [loadReports]);

  useEffect(() => {
    let active = true;
    Promise.all([feed.list({ page: 1, limit: LIMIT }), moderation.listModerators()])
      .then(([feedResult, moderatorResult]) => {
        if (!active) return;
        const items = Array.isArray(feedResult.data) ? feedResult.data : [];
        setPosts(items.filter((item) => item.type === 'post' && item.post).map((item) => item.post));
        setModerators(moderatorResult.data || []);
        setPostError('');
      })
      .catch((err) => { if (active) setPostError(errorMessage(err)); });
    return () => { active = false; };
  }, []);

  const resolve = async (report, nextStatus) => {
    setBusy(`report-${report.id}`);
    setMsg('');
    setRowError('');
    try {
      await moderation.updateReport(report.id, {
        status: nextStatus,
        resolutionNote: notes[report.id] || '',
      });
      setMsg(t('moderation.reportUpdated'));
      loadReports();
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const moderatePost = async (post, patch) => {
    setBusy(`post-${post.id}`);
    setMsg('');
    setRowError('');
    try {
      const result = await moderation.moderatePost(post.id, patch);
      const updated = result?.data || result;
      setPosts((current) => current.map((item) => (String(item.id) === String(post.id) ? updated : item)));
      setMsg(t('moderation.postUpdated'));
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const statusTone = (value) => REPORT_TONES[value] || 'neutral';
  const statusLabel = (value) => t(`moderation.status.${value}`);

  return (
    <>
      <PageHeader eyebrow={t('ux.manage')} title={t('moderation.title')} />
      {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
      {rowError && <InlineAlert tone="error">{rowError}</InlineAlert>}
      <section className="card">
        <h2>{t('moderation.reports')}</h2>
        <ChipFilter
          label={t('moderation.statusFilter')}
          value={status}
          onChange={(next) => { setStatus(next); setPage(1); }}
          options={STATUSES.map((value) => ({ value, label: value ? statusLabel(value) : t('moderation.allStatuses') }))}
        />
        <PageState loading={loading} error={error} empty={!reports.length} emptyText={t('moderation.emptyReports')} onRetry={loadReports}>
          <>
            <div className="moderation-list">
              {reports.map((report) => (
                <article className="moderation-row" key={report.id}>
                  <div className="moderation-row-head">
                    <StatusBadge tone={statusTone(report.status)}>{statusLabel(report.status)}</StatusBadge>
                    <strong><LimitedText>{t(`moderation.target.${report.targetType}`)} #{report.targetId}</LimitedText></strong>
                  </div>
                  <p className="wrap-anywhere">{report.reason}</p>
                  <p className="muted wrap-anywhere">
                    {t('moderation.category')}: {t(`moderation.categoryLabel.${report.category}`)} · {t('moderation.reporter')}: {report.reporterId}
                    {report.createdAt ? ` · ${formatDate(report.createdAt, i18n.language)}` : ''}
                  </p>
                  <input
                    aria-label={t('moderation.resolutionNote')}
                    placeholder={t('moderation.resolutionNote')}
                    maxLength={2000}
                    value={notes[report.id] || ''}
                    onChange={(event) => setNotes({ ...notes, [report.id]: event.target.value })}
                  />
                  <div className="actions">
                    <button type="button" disabled={Boolean(busy)} onClick={() => resolve(report, 'resolved')}>
                      {busy === `report-${report.id}` ? t('common.saving') : t('moderation.resolve')}
                    </button>
                    <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => resolve(report, 'dismissed')}>
                      {t('moderation.dismiss')}
                    </button>
                  </div>
                </article>
              ))}
            </div>
            <Pagination meta={meta} onChange={(next) => setPage(next.page)} />
          </>
        </PageState>
      </section>
      <section className="card">
        <h2>{t('moderation.posts')}</h2>
        {postError && <InlineAlert tone="error">{postError}</InlineAlert>}
        <PageState loading={false} empty={!posts.length} emptyText={t('moderation.emptyPosts')}>
          <div className="moderation-list">
            {posts.map((post) => (
              <article className="moderation-row" key={post.id}>
                <div className="moderation-row-head">
                  <StatusBadge tone={POST_TONES[post.moderationStatus] || 'neutral'}>
                    {t(`moderation.postStatus.${post.moderationStatus || 'visible'}`)}
                  </StatusBadge>
                  <strong><LimitedText>{post.postContent || `#${post.id}`}</LimitedText></strong>
                </div>
                <p className="muted">{t('moderation.postId')}: {post.id} · {t('moderation.author')}: {post.authorId}</p>
                <div className="actions">
                  {post.moderationStatus === 'hidden' ? (
                    <button type="button" disabled={Boolean(busy)} onClick={() => moderatePost(post, { moderationStatus: 'visible' })}>{t('moderation.show')}</button>
                  ) : (
                    <button type="button" disabled={Boolean(busy)} onClick={() => moderatePost(post, { moderationStatus: 'hidden' })}>{t('moderation.hide')}</button>
                  )}
                  <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => moderatePost(post, { isPinned: !post.isPinned })}>
                    {post.isPinned ? t('moderation.unpin') : t('moderation.pin')}
                  </button>
                  <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => moderatePost(post, { isLocked: !post.isLocked })}>
                    {post.isLocked ? t('moderation.unlock') : t('moderation.lock')}
                  </button>
                  <ConfirmButton disabled={Boolean(busy)} message={t('moderation.removeConfirm')} onClick={() => moderatePost(post, { moderationStatus: 'removed' })}>
                    {t('moderation.remove')}
                  </ConfirmButton>
                </div>
              </article>
            ))}
          </div>
        </PageState>
      </section>
      <section className="card">
        <h2>{t('moderation.moderators')}</h2>
        <PageState loading={false} empty={!moderators.length} emptyText={t('moderation.emptyModerators')}>
          <ul className="list">
            {moderators.map((moderator) => (
              <li key={moderator.id}>
                <strong><LimitedText>{moderator.displayName || moderator.username}</LimitedText></strong>
                <span className="muted">
                  {moderator.postModerator ? ` ${t('roles.post_moderator')}` : ''}
                  {moderator.forumOwner ? ` ${t('roles.forum_owner')}` : ''}
                  {moderator.forums?.length ? ` · ${moderator.forums.map((forum) => `${t(forum.role === 'forum_owner' ? 'roles.forum_owner' : 'roles.forum_moderator')} (${forum.categoryId})`).join(', ')}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </PageState>
      </section>
    </>
  );
}

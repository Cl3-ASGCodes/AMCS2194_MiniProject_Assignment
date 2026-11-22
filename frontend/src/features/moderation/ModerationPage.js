import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { feed, moderation } from '../../api/modules';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { ChipFilter, formatDate, InlineAlert, LimitedText, PageHeader, StatusBadge } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';

const LIMIT = 20;
const STATUSES = ['', 'open', 'reviewing', 'resolved', 'dismissed'];
const REPORT_TONES = { open: 'warning', reviewing: 'info', resolved: 'success', dismissed: 'neutral' };
const POST_TONES = { visible: 'success', hidden: 'warning', removed: 'error' };

const loaders = {
  reports: moderation.listReports,
  posts: async (params, options) => {
    const result = await feed.list(params, options);
    const items = Array.isArray(result?.data) ? result.data : [];
    return { data: items.filter((item) => item.type === 'post' && item.post).map((item) => item.post) };
  },
  moderators: (_params, options) => moderation.listModerators(options),
};

export default function ModerationPage() {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [rowErrors, setRowErrors] = useState({});
  const [postOverrides, setPostOverrides] = useState({});

  const params = {
    reports: { ...(status ? { status } : {}), page, limit: LIMIT },
    posts: { page: 1, limit: LIMIT },
    moderators: null,
  };
  const { sections, loadSection, retry } = useAsyncSections(loaders, params, {
    formatError: (err) => errorMessage(err),
  });

  const reportRows = Array.isArray(sections.reports.data) ? sections.reports.data : [];
  const postRows = Array.isArray(sections.posts.data) ? sections.posts.data : [];
  const moderators = Array.isArray(sections.moderators.data) ? sections.moderators.data : [];
  const posts = postRows.map((post) => ({ ...post, ...(postOverrides[post.id] || {}) }));

  const resolve = async (report, nextStatus) => {
    const key = `report-${report.id}`;
    setBusy(key);
    setMsg('');
    setRowErrors((current) => ({ ...current, [key]: '' }));
    try {
      await moderation.updateReport(report.id, {
        status: nextStatus,
        resolutionNote: notes[report.id] || '',
      });
      setMsg(t('moderation.reportUpdated'));
      await loadSection('reports', true);
    } catch (err) {
      setRowErrors((current) => ({ ...current, [key]: errorMessage(err) }));
    } finally {
      setBusy('');
    }
  };

  const moderatePost = async (post, patch) => {
    const key = `post-${post.id}`;
    setBusy(key);
    setMsg('');
    setRowErrors((current) => ({ ...current, [key]: '' }));
    try {
      const result = await moderation.moderatePost(post.id, patch);
      const updated = result?.data || result;
      setPostOverrides((current) => ({ ...current, [post.id]: updated }));
      setMsg(t('moderation.postUpdated'));
    } catch (err) {
      setRowErrors((current) => ({ ...current, [key]: errorMessage(err) }));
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
      <section className="card">
        <h2>{t('moderation.reports')}</h2>
        <ChipFilter
          label={t('moderation.statusFilter')}
          value={status}
          onChange={(next) => { setStatus(next); setPage(1); }}
          options={STATUSES.map((value) => ({ value, label: value ? statusLabel(value) : t('moderation.allStatuses') }))}
        />
        <PageState
          loading={sections.reports.loading}
          error={sections.reports.error}
          empty={!reportRows.length}
          emptyText={t('moderation.emptyReports')}
          onRetry={() => retry('reports')}
        >
          {() => (
            <>
              <div className="moderation-list">
                {reportRows.map((report) => {
                  const key = `report-${report.id}`;
                  return (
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
                      <Field
                        label={t('moderation.resolutionNote')}
                        placeholder={t('moderation.resolutionNote')}
                        maxLength={2000}
                        value={notes[report.id] || ''}
                        onChange={(event) => setNotes({ ...notes, [report.id]: event.target.value })}
                      />
                      {rowErrors[key] && <InlineAlert tone="error">{rowErrors[key]}</InlineAlert>}
                      <div className="actions">
                        <button type="button" disabled={Boolean(busy)} onClick={() => resolve(report, 'resolved')}>
                          {busy === key ? t('common.saving') : t('moderation.resolve')}
                        </button>
                        <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => resolve(report, 'dismissed')}>
                          {t('moderation.dismiss')}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
              <Pagination meta={sections.reports.meta} onChange={(next) => setPage(next.page)} />
            </>
          )}
        </PageState>
      </section>

      <section className="card">
        <h2>{t('moderation.posts')}</h2>
        <PageState
          loading={sections.posts.loading}
          error={sections.posts.error}
          empty={!posts.length}
          emptyText={t('moderation.emptyPosts')}
          onRetry={() => retry('posts')}
        >
          {() => (
            <div className="moderation-list">
              {posts.map((post) => {
                const key = `post-${post.id}`;
                return (
                  <article className="moderation-row" key={post.id}>
                    <div className="moderation-row-head">
                      <StatusBadge tone={POST_TONES[post.moderationStatus] || 'neutral'}>
                        {t(`moderation.postStatus.${post.moderationStatus || 'visible'}`)}
                      </StatusBadge>
                      <strong><LimitedText>{post.postContent || `#${post.id}`}</LimitedText></strong>
                    </div>
                    <p className="muted">{t('moderation.postId')}: {post.id} · {t('moderation.author')}: {post.authorId}</p>
                    {rowErrors[key] && <InlineAlert tone="error">{rowErrors[key]}</InlineAlert>}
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
                      <ConfirmButton
                        disabled={Boolean(busy)}
                        message={t('moderation.removeConfirm')}
                        onClick={() => moderatePost(post, { moderationStatus: 'removed' })}
                      >
                        {t('moderation.remove')}
                      </ConfirmButton>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </PageState>
      </section>

      <section className="card">
        <h2>{t('moderation.moderators')}</h2>
        <PageState
          loading={sections.moderators.loading}
          error={sections.moderators.error}
          empty={!moderators.length}
          emptyText={t('moderation.emptyModerators')}
          onRetry={() => retry('moderators')}
        >
          {() => (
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
          )}
        </PageState>
      </section>
    </>
  );
}

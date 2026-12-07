import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { feed, moderation } from '../../api/modules';
import { isAdmin, useAuth } from '../../auth/AuthContext';
import { statusTone } from '../../config/status';
import ConfirmButton from '../../components/ConfirmButton';
import PageState from '../../components/PageState';
import { FormNotice, InlineAlert, LimitedText, PageHeader, StatusBadge } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';

const LIMIT = 20;

export default function ModerationPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const admin = isAdmin(user);
  const [postOverrides, setPostOverrides] = useState({});
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [rowErrors, setRowErrors] = useState({});

  const loaders = useMemo(() => ({
    posts: async (params, options) => {
      const result = await feed.list(params, options);
      const items = Array.isArray(result?.data) ? result.data : [];
      return { data: items.filter((item) => item.type === 'post' && item.post).map((item) => item.post) };
    },
    moderators: (_params, options) => moderation.listModerators(options),
    violations: (_params, options) => moderation.listViolations({ limit: 100 }, options),
    legalCases: admin
      ? (_params, options) => moderation.listLegalCases({ limit: 20 }, options)
      : () => Promise.resolve({ data: [], meta: null }),
  }), [admin]);

  const params = {
    posts: { page: 1, limit: LIMIT },
    moderators: null,
    violations: null,
    legalCases: null,
  };
  const { sections, retry } = useAsyncSections(loaders, params, {
    formatError: (err) => errorMessage(err),
  });

  const postRows = Array.isArray(sections.posts.data) ? sections.posts.data : [];
  const moderators = Array.isArray(sections.moderators.data) ? sections.moderators.data : [];
  const legalCases = Array.isArray(sections.legalCases.data) ? sections.legalCases.data : [];
  const posts = postRows.map((post) => ({ ...post, ...(postOverrides[post.id] || {}) }));

  const download = async (legalCase, format) => {
    const blob = await moderation.exportLegalCase(legalCase.id, format);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${legalCase.caseReference}.${format}`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const moderatePost = async (post, patch) => {
    const key = `post-${post.id}`;
    setBusy(key);
    setMsg('');
    setRowErrors((current) => ({ ...current, [key]: '' }));
    try {
      const result = await moderation.moderatePost(post.id, patch);
      const next = result?.data || result;
      setPostOverrides((current) => ({ ...current, [post.id]: next }));
      setMsg(t('moderation.postUpdated'));
    } catch (err) {
      setRowErrors((current) => ({ ...current, [key]: errorMessage(err) }));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="stack">
      <PageHeader eyebrow={t('ux.manage')} title={t('moderation.title')} />
      <FormNotice message={msg} />

      <section className="card">
        <h2>{t('reports.queue')}</h2>
        <p className="muted">{t('reports.intro')}</p>
        <Link className="btn" to="/reports">{t('links.reports', 'Reports')}</Link>
      </section>

      {admin && (
        <section className="card moderation-legal">
          <h2>{t('moderation.legalPackets')}</h2>
          <PageState
            loading={sections.legalCases.loading}
            error={sections.legalCases.error}
            empty={!legalCases.length}
            emptyText={t('moderation.emptyLegal')}
            onRetry={() => retry('legalCases')}
          >
            <ul className="plain-list">
              {legalCases.map((legalCase) => (
                <li key={legalCase.id}>
                  <strong><LimitedText>{legalCase.title || legalCase.caseReference}</LimitedText></strong>
                  <span className="muted">{legalCase.caseReference} · {legalCase.status}</span>
                  <div className="row-actions">
                    <button type="button" className="link" onClick={() => download(legalCase, 'json')}>{t('moderation.downloadJson')}</button>
                    <button type="button" className="link" onClick={() => download(legalCase, 'csv')}>{t('moderation.downloadCsv')}</button>
                  </div>
                </li>
              ))}
            </ul>
          </PageState>
        </section>
      )}

      <section className="card moderation-posts">
        <h2>{t('moderation.posts')}</h2>
        <PageState
          loading={sections.posts.loading}
          error={sections.posts.error}
          empty={!posts.length}
          emptyText={t('moderation.emptyPosts')}
          onRetry={() => retry('posts')}
        >
          <div className="moderation-list">
            {posts.map((post) => (
              <article className="moderation-row" key={post.id}>
                <div className="moderation-row-head">
                  <strong><LimitedText>{post.postContent || `#${post.id}`}</LimitedText></strong>
                  <StatusBadge tone={statusTone('post', post.moderationStatus)}>
                    {t(`moderation.postStatus.${post.moderationStatus || 'visible'}`)}
                  </StatusBadge>
                </div>
                <p className="muted">{t('moderation.postId')}: {post.id} · {t('moderation.author')}: {post.authorId}</p>
                {rowErrors[`post-${post.id}`] && <InlineAlert tone="error">{rowErrors[`post-${post.id}`]}</InlineAlert>}
                <div className="row-actions">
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
                    message={t('moderation.removeConfirm')}
                    onClick={() => moderatePost(post, { moderationStatus: 'removed' })}
                    disabled={Boolean(busy)}
                  >
                    {t('moderation.remove')}
                  </ConfirmButton>
                </div>
              </article>
            ))}
          </div>
        </PageState>
      </section>

      <section className="card moderation-moderators">
        <h2>{t('moderation.moderators')}</h2>
        <PageState
          loading={sections.moderators.loading}
          error={sections.moderators.error}
          empty={!moderators.length}
          emptyText={t('moderation.emptyModerators')}
          onRetry={() => retry('moderators')}
        >
          <ul className="plain-list">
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
    </div>
  );
}

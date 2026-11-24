import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { feed, moderation } from '../../api/modules';
import { isAdmin, useAuth } from '../../auth/AuthContext';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { ChipFilter, formatDate, InlineAlert, LimitedText, PageHeader, StatusBadge } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';

const LIMIT = 20;
const STATUSES = ['', 'open', 'reviewing', 'resolved', 'dismissed'];
const ACTIONS = ['none', 'warning', 'remove_content', 'suspend', 'ban'];
const SEVERITIES = ['low', 'medium', 'high'];
const REPORT_TONES = { open: 'warning', reviewing: 'info', resolved: 'success', dismissed: 'neutral' };
const POST_TONES = { visible: 'success', hidden: 'warning', removed: 'error' };

export default function ModerationPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const admin = isAdmin(user);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [notes, setNotes] = useState({});
  const [postOverrides, setPostOverrides] = useState({});
  const [actions, setActions] = useState({});
  const [severities, setSeverities] = useState({});
  const [selected, setSelected] = useState([]);
  const [legalTitle, setLegalTitle] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [rowErrors, setRowErrors] = useState({});

  const loaders = useMemo(() => ({
    reports: moderation.listReports,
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
    reports: { ...(status ? { status } : {}), page, limit: LIMIT },
    posts: { page: 1, limit: LIMIT },
    moderators: null,
    violations: null,
    legalCases: null,
  };
  const { sections, loadSection, retry } = useAsyncSections(loaders, params, {
    formatError: (err) => errorMessage(err),
  });

  const reportRows = Array.isArray(sections.reports.data) ? sections.reports.data : [];
  const postRows = Array.isArray(sections.posts.data) ? sections.posts.data : [];
  const moderators = Array.isArray(sections.moderators.data) ? sections.moderators.data : [];
  const violations = Array.isArray(sections.violations.data) ? sections.violations.data : [];
  const legalCases = Array.isArray(sections.legalCases.data) ? sections.legalCases.data : [];
  const posts = postRows.map((post) => ({ ...post, ...(postOverrides[post.id] || {}) }));
  const violationCounts = useMemo(() => violations.reduce((counts, item) => ({
    ...counts,
    [item.userId]: (counts[item.userId] || 0) + 1,
  }), {}), [violations]);

  const refreshReports = async () => {
    await Promise.all([
      loadSection('reports', true),
      loadSection('violations', true),
      loadSection('legalCases', true),
    ]);
  };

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

  const takeAction = async (report, decision) => {
    const key = `action-${report.id}`;
    const chosen = actions[report.id] || 'warning';
    setBusy(key);
    setMsg('');
    setRowErrors((current) => ({ ...current, [key]: '' }));
    try {
      const result = await moderation.actOnReport(report.id, {
        decision,
        action: chosen,
        violationType: report.category,
        severity: severities[report.id] || 'medium',
        resolutionNote: notes[report.id] || '',
      });
      const actionTaken = result?.data?.actionTaken || result?.actionTaken || chosen;
      setMsg(t('moderation.actionProcessed', { action: t(`moderation.actionTaken.${actionTaken}`) }));
      await refreshReports();
    } catch (err) {
      setRowErrors((current) => ({ ...current, [key]: errorMessage(err) }));
    } finally {
      setBusy('');
    }
  };

  const preserveEvidence = async (report) => {
    const key = `evidence-${report.id}`;
    setBusy(key);
    setMsg('');
    setRowErrors((current) => ({ ...current, [key]: '' }));
    try {
      await moderation.preserveEvidence(report.id, { note: notes[report.id] || '' });
      setMsg(t('moderation.evidencePreserved'));
      await loadSection('legalCases', true);
    } catch (err) {
      setRowErrors((current) => ({ ...current, [key]: errorMessage(err) }));
    } finally {
      setBusy('');
    }
  };

  const download = async (legalCase, format) => {
    const blob = await moderation.exportLegalCase(legalCase.id, format);
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${legalCase.caseReference}.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const prepareLegal = async () => {
    if (!selected.length) return;
    setBusy('legal');
    setMsg('');
    try {
      const result = await moderation.createLegalCase({
        reportIds: selected,
        ...(legalTitle.trim() ? { title: legalTitle.trim() } : {}),
      });
      const legalCase = result?.data || result;
      setMsg(t('moderation.legalPrepared', { reference: legalCase.caseReference }));
      setSelected([]);
      setLegalTitle('');
      await download(legalCase, 'json');
      await loadSection('legalCases', true);
    } catch (err) {
      setMsg('');
      setRowErrors((current) => ({ ...current, legal: errorMessage(err) }));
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

  const toggleSelected = (id) => setSelected((current) => (
    current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
  ));
  const statusTone = (value) => REPORT_TONES[value] || 'neutral';
  const statusLabel = (value) => t(`moderation.status.${value}`);

  return (
    <>
      <PageHeader eyebrow={t('ux.manage')} title={t('moderation.title')} />
      {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
      <section className="card moderation-reports">
        <h2>{t('moderation.reports')}</h2>
        <ChipFilter
          label={t('moderation.statusFilter')}
          value={status}
          onChange={(next) => { setStatus(next); setPage(1); }}
          options={STATUSES.map((value) => ({ value, label: value ? statusLabel(value) : t('moderation.allStatuses') }))}
        />
        {admin && (
          <div className="legal-tools">
            <Field
              label={t('moderation.legalTitle')}
              placeholder={t('moderation.legalTitle')}
              value={legalTitle}
              maxLength={255}
              onChange={(event) => setLegalTitle(event.target.value)}
            />
            <p className="muted">{t('moderation.selectedCount', { count: selected.length })}</p>
            <div className="actions">
              <button type="button" disabled={!selected.length || Boolean(busy)} onClick={prepareLegal}>
                {busy === 'legal' ? t('common.busy') : t('moderation.prepareLegal')}
              </button>
            </div>
            {rowErrors.legal && <InlineAlert tone="error">{rowErrors.legal}</InlineAlert>}
          </div>
        )}
        <PageState
          loading={sections.reports.loading}
          error={sections.reports.error}
          empty={!reportRows.length}
          emptyText={t('moderation.emptyReports')}
          onRetry={() => retry('reports')}
        >
          {() => (
            <>
              <div className="moderation-list moderation-report-list">
                {reportRows.map((report) => {
                  const key = `report-${report.id}`;
                  const chosen = actions[report.id] || 'warning';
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
                      <p className="muted">
                        {t('moderation.violationCount')}: {violationCounts[report.reportedUserId] || 0}
                        {' · '}{t('moderation.banThreshold')}: {sections.violations.summary?.banThreshold || 3}
                      </p>
                      <Field
                        label={t('moderation.resolutionNote')}
                        placeholder={t('moderation.resolutionNote')}
                        maxLength={2000}
                        value={notes[report.id] || ''}
                        onChange={(event) => setNotes({ ...notes, [report.id]: event.target.value })}
                      />
                      <div className="moderation-controls">
                        <Field
                          as="select"
                          label={t('moderation.actionTakenLabel')}
                          value={chosen}
                          onChange={(event) => setActions({ ...actions, [report.id]: event.target.value })}
                        >
                          {ACTIONS.map((value) => (
                            <option key={value} value={value} disabled={!admin && ['suspend', 'ban'].includes(value)}>
                              {t(`moderation.actionTaken.${value}`)}
                            </option>
                          ))}
                        </Field>
                        <Field
                          as="select"
                          label={t('moderation.severity')}
                          value={severities[report.id] || 'medium'}
                          onChange={(event) => setSeverities({ ...severities, [report.id]: event.target.value })}
                        >
                          {SEVERITIES.map((value) => (
                            <option key={value} value={value}>{t(`moderation.severityLabel.${value}`)}</option>
                          ))}
                        </Field>
                        {admin && (
                          <label className="inline-check">
                            <input type="checkbox" checked={selected.includes(report.id)} onChange={() => toggleSelected(report.id)} />
                            {t('moderation.selectForLegal')}
                          </label>
                        )}
                      </div>
                      {rowErrors[key] && <InlineAlert tone="error">{rowErrors[key]}</InlineAlert>}
                      {rowErrors[`action-${report.id}`] && <InlineAlert tone="error">{rowErrors[`action-${report.id}`]}</InlineAlert>}
                      {rowErrors[`evidence-${report.id}`] && <InlineAlert tone="error">{rowErrors[`evidence-${report.id}`]}</InlineAlert>}
                      <div className="actions">
                        <button type="button" disabled={Boolean(busy)} onClick={() => takeAction(report, 'confirm_violation')}>
                          {busy === `action-${report.id}` ? t('common.saving') : t('moderation.confirmViolation')}
                        </button>
                        <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => takeAction(report, 'dismiss')}>
                          {t('moderation.dismiss')}
                        </button>
                        <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => resolve(report, 'resolved')}>
                          {t('moderation.resolve')}
                        </button>
                        {admin && (
                          <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => preserveEvidence(report)}>
                            {t('moderation.preserveEvidence')}
                          </button>
                        )}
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
            {() => (
              <ul className="list">
                {legalCases.map((legalCase) => (
                  <li key={legalCase.id}>
                    <strong><LimitedText>{legalCase.title || legalCase.caseReference}</LimitedText></strong>
                    <span className="muted">{legalCase.caseReference} · {legalCase.status}</span>
                    <div className="actions">
                      <button type="button" className="link" onClick={() => download(legalCase, 'json')}>{t('moderation.downloadJson')}</button>
                      <button type="button" className="link" onClick={() => download(legalCase, 'csv')}>{t('moderation.downloadCsv')}</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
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

      <section className="card moderation-moderators">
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

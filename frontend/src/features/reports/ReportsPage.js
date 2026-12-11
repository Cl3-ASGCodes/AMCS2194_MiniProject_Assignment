import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { moderation, reports as reportsApi } from '../../api/modules';
import { hasAnyRole, isAdmin, MODERATION_ROLES, useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';

const TARGETS = ['content', 'artwork', 'feed_post', 'forum_thread', 'user'];
const CATEGORIES = ['inappropriate', 'cyberbullying', 'copyright', 'scam', 'other'];
const SEVERITIES = ['low', 'medium', 'high'];

// Report forms on content pages redirect here with ?targetType=&targetId=
// (&reportedUser=@tag&returnTo=). Anything invalid falls back to manual entry.
// Legacy ?reportedUserId= numeric links are still accepted on read.
const parseRedirectTarget = (params) => {
  const targetType = params.get('targetType');
  const rawTargetId = (params.get('targetId') || '').trim().replace(/^@+/, '');
  if (!TARGETS.includes(targetType) || !rawTargetId) return null;
  if (targetType !== 'user' && (!/^\d+$/.test(rawTargetId) || Number(rawTargetId) <= 0)) return null;
  if (targetType === 'user' && /^\d+$/.test(rawTargetId) && Number(rawTargetId) <= 0) return null;
  const reportedRaw = (params.get('reportedUser') || params.get('reportedUserId') || '').trim().replace(/^@+/, '');
  return {
    targetType,
    targetId: rawTargetId,
    reportedUser: reportedRaw && !/^\d+$/.test(reportedRaw) ? reportedRaw : undefined,
    reportedUserId: /^\d+$/.test(reportedRaw) && Number(reportedRaw) > 0 ? Number(reportedRaw) : undefined,
  };
};

const parseReturnTo = (value) => (
  value && value.startsWith('/') && !value.startsWith('//') && value !== '/reports' ? value : null
);

export default function ReportsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const isStaff = hasAnyRole(user, MODERATION_ROLES);
  const admin = isAdmin(user);

  const [searchParams] = useSearchParams();
  const redirectTarget = parseRedirectTarget(searchParams);
  const returnTo = parseReturnTo(searchParams.get('returnTo'));
  const lockedTarget = Boolean(redirectTarget);

  const [form, setForm] = useState(() => (
    redirectTarget
      ? { targetType: redirectTarget.targetType, targetId: redirectTarget.targetId, category: 'inappropriate', reason: '' }
      : { targetType: 'feed_post', targetId: '', category: 'inappropriate', reason: '' }
  ));
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [fieldErrs, setFieldErrs] = useState({});

  // Advanced moderation controls state
  const [notes, setNotes] = useState({});
  const [actions, setActions] = useState({});
  const [severities, setSeverities] = useState({});
  const [selected, setSelected] = useState([]);
  const [legalTitle, setLegalTitle] = useState('');

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = statusFilter ? { status: statusFilter } : {};
      const result = isStaff
        ? await reportsApi.list(params)
        : await reportsApi.listMine(params);
      setReports(result?.data || []);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [isStaff, statusFilter]);

  useEffect(() => { loadReports(); }, [loadReports]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setFieldErrs({});
    if (form.reason.trim().length < 5) {
      setFieldErrs({ reason: t('moderation.reportTooShort') });
      return;
    }
    try {
      await reportsApi.create({
        ...form,
        targetId: form.targetType === 'user'
          ? String(form.targetId).trim().replace(/^@+/, '')
          : Number(form.targetId),
        ...(redirectTarget?.reportedUser ? { reportedUser: redirectTarget.reportedUser } : {}),
        ...(!redirectTarget?.reportedUser && redirectTarget?.reportedUserId ? { reportedUserId: redirectTarget.reportedUserId } : {}),
      });
      setForm((prev) => ({ ...prev, targetId: lockedTarget ? prev.targetId : '', reason: '' }));
      setMessage(t('reports.submitted'));
      await loadReports();
    } catch (err) {
      const errs = fieldErrors(err);
      if (Object.keys(errs).length) setFieldErrs(errs);
      else setError(errorMessage(err));
    }
  };

  const updateStatus = async (reportId, status) => {
    setBusyId(reportId);
    setError('');
    setMessage('');
    try {
      await reportsApi.update(reportId, {
        status,
        ...(notes[reportId] ? { resolutionNote: notes[reportId] } : {}),
      });
      setMessage(t('reports.updated'));
      await loadReports();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const runDecision = async (report, decision) => {
    const action = decision === 'confirm_violation' ? (actions[report.id] || 'none') : 'none';
    if (['suspend', 'ban'].includes(action) && !window.confirm(t('reports.confirm.suspend'))) return;
    setBusyId(report.id);
    setError('');
    setMessage('');
    try {
      const result = await reportsApi.action(report.id, {
        decision,
        action,
        violationType: report.category,
        severity: severities[report.id] || 'medium',
        ...(notes[report.id] ? { resolutionNote: notes[report.id] } : {}),
      });
      const actionTaken = result?.data?.actionTaken || result?.actionTaken || action;
      setMessage(t('moderation.actionProcessed', { action: t(`moderation.actionTaken.${actionTaken}`) }));
      await loadReports();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const preserveEvidence = async (reportId) => {
    setBusyId(reportId);
    setError('');
    setMessage('');
    try {
      await moderation.preserveEvidence(reportId, { note: notes[reportId] || '' });
      setMessage(t('moderation.evidencePreserved'));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const prepareLegal = async () => {
    if (!selected.length) return;
    setBusyId('legal');
    setError('');
    setMessage('');
    try {
      const result = await moderation.createLegalCase({
        reportIds: selected,
        ...(legalTitle.trim() ? { title: legalTitle.trim() } : {}),
      });
      const legalCase = result?.data || result;
      setMessage(t('moderation.legalPrepared', { reference: legalCase.caseReference }));
      setSelected([]);
      setLegalTitle('');
      const blob = await moderation.exportLegalCase(legalCase.id, 'json');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${legalCase.caseReference}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (reportId) => {
    if (!window.confirm(t('reports.confirm.delete'))) return;
    setBusyId(reportId);
    setError('');
    setMessage('');
    try {
      await reportsApi.remove(reportId);
      setMessage(t('reports.deleted'));
      await loadReports();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const toggleSelected = (reportId) => {
    setSelected((prev) => (prev.includes(reportId) ? prev.filter((id) => id !== reportId) : [...prev, reportId]));
  };

  const availableActions = admin
    ? ['none', 'warning', 'remove_content', 'suspend', 'ban']
    : ['none', 'warning', 'remove_content'];

  return (
    <>
      <section className="card">
        <h1>{t('reports.title')}</h1>
        <p className="muted">{t('reports.intro')}</p>
        {lockedTarget && (
          <p className="muted">
            {t('reports.reportingTarget', 'Reporting: {{target}} #{{id}}', { target: t(`reports.targets.${form.targetType}`), id: form.targetId })}{redirectTarget?.reportedUser ? ` · @${redirectTarget.reportedUser}` : ''}
            {returnTo && (
              <> · <Link className="link" to={returnTo}>{t('reports.backToContent', 'Back to content')}</Link></>
            )}
          </p>
        )}
        <form onSubmit={submit}>
          <Field as="select" label={t('reports.targetType')} value={form.targetType} disabled={lockedTarget} onChange={(e) => setForm({ ...form, targetType: e.target.value })}>
            {TARGETS.map((type) => <option key={type} value={type}>{t(`reports.targets.${type}`)}</option>)}
          </Field>
          <Field label={t('reports.targetId')} type="number" min="1" value={form.targetId} disabled={lockedTarget} onChange={(e) => setForm({ ...form, targetId: e.target.value })} required />
          <Field as="select" label={t('reports.category')} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {CATEGORIES.map((category) => <option key={category} value={category}>{t(`reports.categories.${category}`)}</option>)}
          </Field>
          <Field as="textarea" rows={4} label={t('reports.reason')} value={form.reason} maxLength={2000} error={fieldErrs.reason} autoFocus={lockedTarget} onChange={(e) => { setForm({ ...form, reason: e.target.value }); setFieldErrs((prev) => ({ ...prev, reason: undefined })); }} required />
          {error && <p className="err">{error}</p>}
          {message && <p className="ok">{message}</p>}
          <button>{t('reports.submit')}</button>
        </form>
      </section>

      <section className="card">
        <div className="reports-heading">
          <h2>{isStaff ? t('reports.queue') : t('reports.myReports')}</h2>
          <label className="field">
            <select aria-label={t('reports.filterStatus')} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">{t('reports.allStatuses')}</option>
              {['open', 'reviewing', 'resolved', 'dismissed'].map((status) => <option key={status} value={status}>{t(`reports.statuses.${status}`)}</option>)}
            </select>
          </label>
        </div>

        {admin && (
          <div className="legal-tools">
            <Field
              label={t('moderation.legalTitle')}
              placeholder={t('moderation.legalTitle')}
              value={legalTitle}
              onChange={(e) => setLegalTitle(e.target.value)}
            />
            <p className="muted">{t('moderation.selectedCount', { count: selected.length })}</p>
            <button type="button" disabled={!selected.length || busyId === 'legal'} onClick={prepareLegal}>
              {busyId === 'legal' ? t('common.busy') : t('moderation.prepareLegal')}
            </button>
          </div>
        )}

        {loading ? <p className="muted">{t('loading')}</p> : reports.length === 0 ? <p className="muted">{t('reports.empty')}</p> : (
          <div className="report-list">
            {reports.map((report) => (
              <article key={report.id} className="report-item">
                <div className="reports-heading">
                  <strong>#{report.id} · {t(`reports.categories.${report.category}`)}</strong>
                  <span className={`pill report-${report.status}`}>{t(`reports.statuses.${report.status}`)}</span>
                </div>
                <p>{t('reports.target')}: {t(`reports.targets.${report.targetType}`)} #{report.targetId}{report.reportedUser?.username ? ` · @${report.reportedUser.username}` : ''}</p>
                <p>{report.reason}</p>
                {report.resolutionNote && <p className="muted">{t('reports.resolution')}: {report.resolutionNote}</p>}
                {isStaff ? (
                  <div className="moderation-controls">
                    <Field
                      label={t('moderation.resolutionNote')}
                      placeholder={t('moderation.resolutionNote')}
                      value={notes[report.id] || ''}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [report.id]: e.target.value }))}
                    />
                    <Field
                      as="select"
                      label={t('moderation.actionTakenLabel')}
                      value={actions[report.id] || 'none'}
                      onChange={(e) => setActions((prev) => ({ ...prev, [report.id]: e.target.value }))}
                    >
                      {availableActions.map((value) => (
                        <option key={value} value={value}>{t(`moderation.actionTaken.${value}`)}</option>
                      ))}
                    </Field>
                    <Field
                      as="select"
                      label={t('moderation.severity')}
                      value={severities[report.id] || 'medium'}
                      onChange={(e) => setSeverities((prev) => ({ ...prev, [report.id]: e.target.value }))}
                    >
                      {SEVERITIES.map((value) => (
                        <option key={value} value={value}>{t(`moderation.severityLabel.${value}`)}</option>
                      ))}
                    </Field>
                    {admin && (
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={selected.includes(report.id)}
                          onChange={() => toggleSelected(report.id)}
                        />
                        {t('moderation.selectForLegal')}
                      </label>
                    )}
                    <div className="report-actions">
                      {report.status === 'open' && (
                        <button type="button" disabled={busyId === report.id} onClick={() => updateStatus(report.id, 'reviewing')}>
                          {t('reports.startReview')}
                        </button>
                      )}
                      <button type="button" disabled={busyId === report.id} onClick={() => runDecision(report, 'confirm_violation')}>
                        {t('moderation.confirmViolation')}
                      </button>
                      <button type="button" className="ghost" disabled={busyId === report.id} onClick={() => runDecision(report, 'dismiss')}>
                        {t('moderation.dismiss')}
                      </button>
                      <button type="button" className="ghost" disabled={busyId === report.id} onClick={() => updateStatus(report.id, 'resolved')}>
                        {t('reports.resolve')}
                      </button>
                      {admin && (
                        <button type="button" className="ghost" disabled={busyId === report.id} onClick={() => preserveEvidence(report.id)}>
                          {t('moderation.preserveEvidence')}
                        </button>
                      )}
                      <button type="button" className="ghost" disabled={busyId === report.id} onClick={() => remove(report.id)}>
                        {t('delete')}
                      </button>
                    </div>
                  </div>
                ) : report.status === 'open' && (
                  <div className="report-actions">
                    <button type="button" className="ghost" disabled={busyId === report.id} onClick={() => remove(report.id)}>
                      {t('delete')}
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api, { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';

const TARGETS = ['content', 'artwork', 'feed_post', 'forum_thread', 'user'];
const CATEGORIES = ['inappropriate', 'cyberbullying', 'copyright', 'other'];
const isStaffRole = (role) => ['moderator', 'admin'].includes(role);

export default function ReportsPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const isStaff = isStaffRole(user.role);
  const [form, setForm] = useState({ targetType: 'feed_post', targetId: '', category: 'inappropriate', reason: '' });
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const endpoint = isStaff ? '/reports' : '/reports/mine';
      const params = { limit: 50, sort: 'createdAt', dir: 'desc' };
      if (isStaff && statusFilter) params.status = statusFilter;
      const response = await api.get(endpoint, { params });
      setReports(response.data.data || []);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [isStaff, statusFilter]);

  useEffect(() => { loadReports(); }, [loadReports]);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setMessage('');
    try {
      await api.post('/reports', { ...form, targetId: Number(form.targetId) });
      setForm({ targetType: 'feed_post', targetId: '', category: 'inappropriate', reason: '' });
      setMessage(t('reports.submitted'));
      await loadReports();
    } catch (err) { setError(errorMessage(err)); }
  };

  const updateStatus = async (reportId, status) => {
    setBusyId(reportId); setError(''); setMessage('');
    try {
      await api.patch(`/reports/${reportId}`, { status });
      setMessage(t('reports.updated'));
      await loadReports();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusyId(null); }
  };

  const runAction = async (reportId, action) => {
    const confirmed = window.confirm(t(`reports.confirm.${action}`));
    if (!confirmed) return;
    setBusyId(reportId); setError(''); setMessage('');
    try {
      await api.post(`/reports/${reportId}/action`, { action });
      setMessage(t('reports.actionDone'));
      await loadReports();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusyId(null); }
  };

  const remove = async (reportId) => {
    if (!window.confirm(t('reports.confirm.delete'))) return;
    setBusyId(reportId); setError(''); setMessage('');
    try {
      await api.delete(`/reports/${reportId}`);
      setMessage(t('reports.deleted'));
      await loadReports();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusyId(null); }
  };

  return (
    <>
      <section className="card">
        <h1>{t('reports.title')}</h1>
        <p className="muted">{t('reports.intro')}</p>
        <form onSubmit={submit}>
          <Field as="select" label={t('reports.targetType')} value={form.targetType} onChange={(e) => setForm({ ...form, targetType: e.target.value })}>
            {TARGETS.map((type) => <option key={type} value={type}>{t(`reports.targets.${type}`)}</option>)}
          </Field>
          <Field label={t('reports.targetId')} type="number" min="1" value={form.targetId} onChange={(e) => setForm({ ...form, targetId: e.target.value })} required />
          <Field as="select" label={t('reports.category')} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {CATEGORIES.map((category) => <option key={category} value={category}>{t(`reports.categories.${category}`)}</option>)}
          </Field>
          <Field as="textarea" rows={4} label={t('reports.reason')} value={form.reason} maxLength={2000} onChange={(e) => setForm({ ...form, reason: e.target.value })} required />
          {error && <p className="err">{error}</p>}
          {message && <p className="ok">{message}</p>}
          <button>{t('reports.submit')}</button>
        </form>
      </section>

      <section className="card">
        <div className="reports-heading">
          <h2>{isStaff ? t('reports.queue') : t('reports.myReports')}</h2>
          {isStaff && (
            <select aria-label={t('reports.filterStatus')} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">{t('reports.allStatuses')}</option>
              {['open', 'reviewing', 'resolved', 'dismissed'].map((status) => <option key={status} value={status}>{t(`reports.statuses.${status}`)}</option>)}
            </select>
          )}
        </div>
        {loading ? <p className="muted">{t('loading')}</p> : reports.length === 0 ? <p className="muted">{t('reports.empty')}</p> : (
          <div className="report-list">
            {reports.map((report) => (
              <article className="report-item" key={report.id}>
                <div className="reports-heading">
                  <strong>#{report.id} · {t(`reports.categories.${report.category}`)}</strong>
                  <span className={`pill report-${report.status}`}>{t(`reports.statuses.${report.status}`)}</span>
                </div>
                <p>{t('reports.target')}: {t(`reports.targets.${report.targetType}`)} #{report.targetId}</p>
                <p>{report.reason}</p>
                <p className="muted">{new Date(report.createdAt).toLocaleString()}</p>
                {report.resolutionNote && <p className="muted">{t('reports.resolution')}: {report.resolutionNote}</p>}
                {isStaff && (
                  <div className="report-actions">
                    {report.status === 'open' && <button disabled={busyId === report.id} onClick={() => updateStatus(report.id, 'reviewing')}>{t('reports.startReview')}</button>}
                    {report.status === 'reviewing' && (
                      <>
                        <button disabled={busyId === report.id} onClick={() => updateStatus(report.id, 'resolved')}>{t('reports.resolve')}</button>
                        <button className="ghost" disabled={busyId === report.id} onClick={() => updateStatus(report.id, 'dismissed')}>{t('reports.dismiss')}</button>
                        {report.targetType !== 'user' && <button className="danger-btn" disabled={busyId === report.id} onClick={() => runAction(report.id, 'takedown')}>{t('reports.takedown')}</button>}
                        <button className="ghost" disabled={busyId === report.id} onClick={() => runAction(report.id, 'warning')}>{t('reports.warning')}</button>
                        <button className="danger-btn" disabled={busyId === report.id} onClick={() => runAction(report.id, 'suspend')}>{t('reports.suspend')}</button>
                      </>
                    )}
                    <button className="ghost" disabled={busyId === report.id} onClick={() => remove(report.id)}>{t('delete')}</button>
                  </div>
                )}
                {!isStaff && report.status === 'open' && (
                  <div className="report-actions"><button className="ghost" disabled={busyId === report.id} onClick={() => remove(report.id)}>{t('delete')}</button></div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

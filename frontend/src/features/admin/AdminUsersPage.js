import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { admin, users } from '../../api/modules';
import { errorMessage, fieldErrors } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import { ChipFilter, InlineAlert, PageHeader, StatusBadge } from '../../components/ui';

const STATUSES = ['active', 'suspended', 'banned'];
const STATUS_KEYS = {
  active: 'admin.statusActive',
  suspended: 'admin.statusSuspended',
  banned: 'admin.statusBanned',
};
const STATUS_TONES = {
  active: 'success',
  suspended: 'warning',
  banned: 'error',
};

export default function AdminUsersPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [username, setUsername] = useState('');
  const [resolved, setResolved] = useState(null);
  const [searched, setSearched] = useState(false);
  const [looking, setLooking] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [status, setStatus] = useState('');
  const [fields, setFields] = useState({});
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const self = Boolean(resolved && user && String(resolved.id) === String(user.id));
  const statusLabel = (value) => t(STATUS_KEYS[value] || 'common.status');
  const statusTone = (value) => STATUS_TONES[value] || 'neutral';
  const roleLabel = (value) => t(
    value === 'admin' ? 'ux.roleAdmin'
      : value === 'moderator' ? 'ux.roleModerator'
        : value === 'creator' ? 'ux.roleCreator'
          : 'ux.roleUser',
  );

  const runLookup = async () => {
    setLookupError('');
    setError('');
    setMsg('');
    setFields({});
    setResolved(null);
    setStatus('');
    setSearched(true);
    if (!username.trim()) {
      setLookupError(t('common.required'));
      return;
    }
    setLooking(true);
    try {
      const res = await users.getByUsername(username.trim());
      const found = res?.data || res;
      if (found?.id) {
        setResolved({
          id: found.id,
          username: found.username,
          role: found.role,
          accountStatus: found.accountStatus,
        });
      }
    } catch (err) {
      setLookupError(errorMessage(err));
      setFields(fieldErrors(err));
    } finally {
      setLooking(false);
    }
  };

  const lookup = (event) => {
    event.preventDefault();
    runLookup();
  };

  const change = async (event) => {
    event.preventDefault();
    setError('');
    setMsg('');
    setFields({});
    if (!resolved || self) return;
    if (!STATUSES.includes(status)) {
      setFields({ accountStatus: t('common.required') });
      return;
    }
    setBusy(true);
    try {
      await admin.setUserStatus(resolved.id, status);
      setMsg(t('admin.statusChanged'));
      setResolved((current) => current && { ...current, accountStatus: status });
    } catch (err) {
      setError(errorMessage(err));
      setFields(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader eyebrow={t('ux.manage')} title={t('admin.usersTitle')} />
      <form className="card" onSubmit={lookup}>
        <Field label={t('admin.lookupUsername')} value={username} onChange={(event) => setUsername(event.target.value)} error={fields.username} required />
        <button disabled={looking || busy}>{looking ? t('common.loading') : t('admin.lookup')}</button>
      </form>
      {searched && (
        <div className="card">
          <PageState loading={looking} error={lookupError} onRetry={runLookup} empty={!resolved} emptyText={t('admin.userNotFound')}>
            <form onSubmit={change}>
              <div className="filter-grid">
                <Field label={t('admin.userId')} value={resolved.id} readOnly />
                <Field label={t('admin.lookupUsername')} value={resolved.username || ''} readOnly />
                <Field label={t('admin.role')} value={resolved.role ? roleLabel(resolved.role) : ''} readOnly />
              </div>
              {STATUS_KEYS[resolved.accountStatus] && (
                <div className="status-line">
                  <span className="muted">{t('admin.currentStatus')}:</span>
                  <StatusBadge tone={statusTone(resolved.accountStatus)}>{statusLabel(resolved.accountStatus)}</StatusBadge>
                </div>
              )}
              <p className="muted">{t('admin.newStatus')}</p>
              <ChipFilter
                label={t('admin.newStatus')}
                value={status}
                onChange={setStatus}
                options={STATUSES.map((value) => ({ value, label: statusLabel(value) }))}
              />
              {fields.accountStatus && <InlineAlert tone="error">{fields.accountStatus}</InlineAlert>}
              {self && <InlineAlert tone="warning">{t('admin.selfChangeBlocked')}</InlineAlert>}
              {error && <InlineAlert tone="error">{error}</InlineAlert>}
              {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
              <button disabled={busy || looking || self}>{busy ? t('common.saving') : t('admin.changeStatus')}</button>
            </form>
          </PageState>
        </div>
      )}
    </>
  );
}

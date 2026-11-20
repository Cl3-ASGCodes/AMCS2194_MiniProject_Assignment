import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { admin, users } from '../../api/modules';
import { errorMessage, fieldErrors } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';
import PageState from '../../components/PageState';

const STATUSES = ['active', 'suspended', 'banned'];
const STATUS_KEYS = {
  active: 'admin.statusActive',
  suspended: 'admin.statusSuspended',
  banned: 'admin.statusBanned',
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
      <form className="card" onSubmit={lookup}>
        <h1>{t('admin.usersTitle')}</h1>
        <Field label={t('admin.lookupUsername')} value={username} onChange={(event) => setUsername(event.target.value)} error={fields.username} required />
        <button disabled={looking || busy}>{looking ? t('common.loading') : t('admin.lookup')}</button>
      </form>
      {searched && (
        <div className="card">
          <PageState loading={looking} error={lookupError} onRetry={runLookup} empty={!resolved} emptyText={t('admin.userNotFound')}>
            <form onSubmit={change}>
              <Field label={t('admin.userId')} value={resolved.id} readOnly />
              <Field label={t('admin.lookupUsername')} value={resolved.username || ''} readOnly />
              <Field label={t('admin.role')} value={resolved.role || ''} readOnly />
              {STATUS_KEYS[resolved.accountStatus] && <div className="muted">{t('admin.currentStatus')}: {statusLabel(resolved.accountStatus)}</div>}
              <Field as="select" label={t('admin.newStatus')} value={status} onChange={(event) => setStatus(event.target.value)} error={fields.accountStatus} required>
                <option value="">{t('admin.newStatus')}</option>
                {STATUSES.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}
              </Field>
              {self && <p className="err">{t('admin.selfChangeBlocked')}</p>}
              {error && <p className="err">{error}</p>}
              {msg && <p className="ok">{msg}</p>}
              <button disabled={busy || looking || self}>{busy ? t('common.saving') : t('admin.changeStatus')}</button>
            </form>
          </PageState>
        </div>
      )}
    </>
  );
}

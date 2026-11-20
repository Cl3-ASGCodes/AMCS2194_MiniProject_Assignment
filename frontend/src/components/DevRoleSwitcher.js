import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { dev } from '../api/modules';
import { errorMessage, setDevBypass } from '../api/client';
import { useAuth } from '../auth/AuthContext';

const ROLES = ['user', 'creator', 'moderator', 'admin'];

export default function DevRoleSwitcher() {
  const { t } = useTranslation();
  const { applySession, reloadUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  if (process.env.NODE_ENV === 'production' || process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER !== '1') return null;

  const switchRole = async (role) => {
    if (!role) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const payload = await dev.token(role);
      applySession({ accessToken: payload.data.token, user: payload.data.user });
      await reloadUser();
      setDevBypass(true);
      setMessage(t('dev.switched', { role }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <label className="dev-switcher" title={t('dev.hint')}>
      <span>{t('dev.label')}</span>
      <select value="" disabled={busy} onChange={(event) => switchRole(event.target.value)}>
        <option value="">…</option>
        {ROLES.map((role) => <option key={role} value={role}>{t('dev.switchTo', { role })}</option>)}
      </select>
      {error && <small className="err">{error}</small>}
      {message && <small className="ok">{message}</small>}
    </label>
  );
}

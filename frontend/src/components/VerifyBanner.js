import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import api, { errorMessage } from '../api/client';
import { useAuth } from '../auth/AuthContext';

export default function VerifyBanner() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!user || user.accountStatus !== 'pending') return null; // 'pending' = email not verified yet

  const resend = async () => {
    setBusy(true);
    setError('');
    try { await api.post('/auth/resend-verification'); setSent(true); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  };

  return (
    <div className="banner warn">
      <span>{sent ? t('auth.resent') : t('auth.verifyBanner')}</span>
      {!sent && <button className="ghost" disabled={busy} onClick={resend}>{busy ? t('common.sending') : t('auth.resend')}</button>}
      {error && <span className="err">{error}</span>}
    </div>
  );
}

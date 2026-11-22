import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../api/client';
import { auth } from '../api/modules';
import { useAuth } from '../auth/AuthContext';
import { InlineAlert } from './ui';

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
    try { await auth.resendVerification(); setSent(true); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  };

  return (
    <div className="banner warn">
      <span>{t('auth.verifyBanner')}</span>
      {!sent && <button className="ghost" disabled={busy} onClick={resend}>{busy ? t('common.sending') : t('auth.resend')}</button>}
      {sent && <InlineAlert tone="success">{t('auth.resent')}</InlineAlert>}
      {error && <InlineAlert tone="error">{error}</InlineAlert>}
    </div>
  );
}

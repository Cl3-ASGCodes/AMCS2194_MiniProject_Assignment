import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../api/client';
import { useAuth } from '../auth/AuthContext';

export default function VerifyBanner() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [sent, setSent] = useState(false);
  if (!user || user.accountStatus !== 'pending') return null; // 'pending' = email not verified yet
  return (
    <div className="banner warn">
      <span>{sent ? t('auth.resent') : t('auth.verifyBanner')}</span>
      {!sent && <button className="ghost" onClick={async () => { await api.post('/auth/resend-verification'); setSent(true); }}>{t('auth.resend')}</button>}
    </div>
  );
}

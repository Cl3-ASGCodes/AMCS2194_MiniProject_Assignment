import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../api/client';
import { useAuth } from '../auth/AuthContext';

// The "simple, skippable tutorial": shown until users.tutorial_dismissed is true.
export default function TutorialBanner() {
  const { user, setUser } = useAuth();
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  if (!user || user.tutorialDismissed) return null;
  const skip = async () => {
    setBusy(true);
    try { setUser((await api.patch('/users/me/settings', { tutorialDismissed: true })).data.data); } finally { setBusy(false); }
  };
  return (
    <div className="banner info">
      <span>{t('tutorial.text')}</span>
      <button className="ghost" disabled={busy} onClick={skip}>{t('skip')}</button>
    </div>
  );
}

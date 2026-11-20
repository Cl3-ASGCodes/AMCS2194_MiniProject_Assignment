import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../api/client';
import { useAuth } from '../auth/AuthContext';

export default function TutorialBanner() {
  const { user, setUser } = useAuth();
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  if (!user || user.tutorialDismissed) return null;
  const skip = async () => {
    setBusy(true);
    try { setUser((await api.patch('/users/me/settings', { tutorialDismissed: true })).data.data); } finally { setBusy(false); }
  };
  const steps = [
    [t('ux.explore'), t('ux.tourOne')],
    [t('ux.connect'), t('ux.tourTwo')],
    [t('links.tips'), t('ux.tourThree')],
  ];
  return (
    <section className="card">
      <div className="shelf-head">
        <div>
          <p className="eyebrow">{t('appName')}</p>
          <h2>{t('ux.tourTitle')}</h2>
          <p className="muted">{t('tutorial.text')}</p>
        </div>
        <button className="ghost" disabled={busy} onClick={skip}>{t('skip')}</button>
      </div>
      <ol className="tour-list">
        {steps.map(([title, text], index) => (
          <li key={title}>
            <span>{index + 1}</span>
            <div><strong>{title}</strong><p className="muted">{text}</p></div>
          </li>
        ))}
      </ol>
      <p className="muted">{t('ux.tourHint')}</p>
    </section>
  );
}

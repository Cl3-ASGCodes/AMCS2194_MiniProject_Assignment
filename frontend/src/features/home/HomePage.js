import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthContext';

// Only routes that exist in this repository are offered as default landing pages.
const LANDING_ROUTES = { home: '/', profile: '/profile', settings: '/settings', reports: '/reports' };

const MODULES = [
  ['Auth: register, login, refresh, email verify, password reset', true],
  ['Module 1: User profile, localization, age settings and custom landing page', true],
  ['Uploads: presigned direct-to-storage', true],
  ['Notifications: list, unread count, real-time', true],
  ['Module 7: User reporting and moderator review queue', true],
  ['Artwork portfolio (M3)', false], ['Comic and novel reader (M2)', false], ['Subscriptions, tips, commissions (M4)', false],
  ['Social feed (M5)', false], ['Forum (M6)', false], ['Admin and ads (M8)', false], ['Chat', false],
];

export default function HomePage() {
  const { t } = useTranslation();
  const { user, status } = useAuth();
  const [redirectTo, setRedirectTo] = useState(null);

  useEffect(() => {
    if (status !== 'authed' || !user) return;
    const selected = user.landingPageConfig?.defaultPage || 'home';
    const destination = LANDING_ROUTES[selected] || '/';
    if (destination === '/') return;

    // Apply the preference once per signed-in browser session, not every time Home is opened.
    const key = `acg:landing-redirected:${user.id}`;
    try {
      if (window.sessionStorage.getItem(key) === '1') return;
      window.sessionStorage.setItem(key, '1');
      setRedirectTo(destination);
    } catch {
      // If session storage is unavailable, avoid repeatedly redirecting the user.
    }
  }, [status, user]);

  if (status === 'loading') return <p className="muted">{t('loading')}</p>;
  if (redirectTo) return <Navigate to={redirectTo} replace />;

  return (
    <div className="card">
      <h1>{t('appName')}</h1>
      <p className="muted">{t('home.intro')}</p>
      <ul className="modules">
        {MODULES.map(([name, ready]) => (
          <li key={name}><span className={ready ? 'pill ready' : 'pill'}>{ready ? t('home.ready') : t('home.planned')}</span> {name}</li>
        ))}
      </ul>
    </div>
  );
}

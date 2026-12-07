import { Link, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth/AuthContext';
import LanguageSwitcher from './LanguageSwitcher';
import NotificationBell from '../features/notifications/NotificationBell';
import TutorialBanner from './TutorialBanner';
import VerifyBanner from './VerifyBanner';

export default function Layout() {
  const { user, logout } = useAuth();
  const { t } = useTranslation();
  return (
    <>
      <header className="top">
        <Link to="/" className="brand">{t('appName')}</Link>
        <nav>
          <Link to="/">{t('nav.home')}</Link>
          {user && <Link to="/profile">{t('nav.profile')}</Link>}
          {user && <Link to="/settings">{t('nav.settings')}</Link>}
          {user && <Link to="/reports">{t('nav.reports')}</Link>}
        </nav>
        <div className="right">
          <LanguageSwitcher />
          {user ? (
            <>
              <NotificationBell />
              <button className="ghost" onClick={logout}>{t('nav.logout')}</button>
            </>
          ) : (
            <>
              <Link to="/login">{t('nav.login')}</Link>
              <Link to="/register" className="btn">{t('nav.register')}</Link>
            </>
          )}
        </div>
      </header>
      <VerifyBanner />
      <TutorialBanner />
      <main className="page"><Outlet /></main>
    </>
  );
}

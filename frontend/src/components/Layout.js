import { useCallback, useEffect, useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { hasRole, MODERATION_ROLES, useAuth } from '../auth/AuthContext';
import { debugToolsEnabled } from '../config/features';
import { buildMobileNav, buildNavGroups } from '../config/navigation';
import CommandSheet from './CommandSheet';
import DevRoleSwitcher from './DevRoleSwitcher';
import LanguageSwitcher from './LanguageSwitcher';
import NotificationBell from '../features/notifications/NotificationBell';
import ShellBottomNav from './ShellBottomNav';
import ShellRail from './ShellRail';
import TutorialBanner from './TutorialBanner';
import UserMenu from './UserMenu';
import VerifyBanner from './VerifyBanner';
import Icon from './Icon';

export default function Layout() {
  const { user, logout, hasRole: canRole } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [commandOpen, setCommandOpen] = useState(false);
  const can = (role) => (canRole ? canRole(role) : hasRole(user, role));
  const creator = can('creator');
  const admin = can('admin');
  const permissions = {
    signedIn: !!user,
    verified: user?.accountStatus === 'active',
    creator,
    manageItems: creator || admin,
    admin,
    moderate: MODERATION_ROLES.some((role) => can(role)),
    debug: admin && debugToolsEnabled(),
  };
  const groups = buildNavGroups({ t, permissions });
  const mobileLinks = buildMobileNav({ t, permissions });
  const closeCommand = useCallback(() => setCommandOpen(false), []);

  const runSearch = (value) => {
    const term = value.trim();
    setQuery(term);
    navigate(`/posts?q=${encodeURIComponent(term)}`);
  };

  const submitSearch = (event) => {
    event.preventDefault();
    runSearch(query);
    closeCommand();
  };

  useEffect(() => {
    function handleKeyDown(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen(true);
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <>
      <a className="skip-link" href="#main-content">{t('ux.skip')}</a>
      <div className="app-shell">
        <ShellRail groups={groups} />
        <div className="shell-main">
          <header className="shell-topbar">
            <Link to="/" className="shell-mobile-brand">
              <Icon name="sparkles" size={20} />
              {t('appName')}
            </Link>
            <form className="shell-search" role="search" onSubmit={submitSearch}>
              <Icon name="search" size={18} />
              <input
                type="search"
                name="q"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={t('ux.searchPosts')}
                placeholder={t('ux.searchPlaceholder')}
              />
              <button type="submit">
                <Icon name="arrowRight" size={16} />
                <span>{t('ux.searchPosts')}</span>
              </button>
            </form>
            <div className="shell-actions">
              <button type="button" className="shell-command-button" title={t('ux.searchPosts')} aria-keyshortcuts="Control+K Meta+K" onClick={() => setCommandOpen(true)}>
                <Icon name="search" size={18} />
                <span>{t('ux.searchPlaceholder')}</span>
                <kbd>⌘K</kbd>
              </button>
              <DevRoleSwitcher />
              <LanguageSwitcher />
              <div className="shell-notifications"><NotificationBell /></div>
              {user ? (
                <UserMenu user={user} logout={logout} />
              ) : (
                <div className="shell-auth">
                  <Link className="nav-link" to="/login">{t('nav.login')}</Link>
                  <Link to="/register" className="btn">{t('nav.register')}</Link>
                </div>
              )}
            </div>
          </header>
          <VerifyBanner />
          <TutorialBanner />
          <main className="page" id="main-content"><Outlet /></main>
        </div>
      </div>
      <ShellBottomNav links={mobileLinks} />
      <CommandSheet
        open={commandOpen}
        onClose={closeCommand}
        groups={groups}
        query={query}
        onQueryChange={setQuery}
        onSearch={(value) => {
          runSearch(value);
          closeCommand();
        }}
      />
    </>
  );
}

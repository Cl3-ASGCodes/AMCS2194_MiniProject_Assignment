import { useCallback, useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { hasRole, MODERATION_ROLES, useAuth } from '../auth/AuthContext';
import { debugToolsEnabled } from '../config/features';
import { buildMobileNav, buildNavGroups } from '../config/navigation';
import CommandSheet from './CommandSheet';
import LanguageSwitcher from './LanguageSwitcher';
import NotificationBell from '../features/notifications/NotificationBell';
import MobileNavSheet from './MobileNavSheet';
import ShellBottomNav from './ShellBottomNav';
import ShellRail from './ShellRail';
import UserMenu from './UserMenu';
import VerifyBanner from './VerifyBanner';
import Icon from './Icon';

export default function Layout() {
  const { user, logout, logoutAll, hasRole: canRole } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [query, setQuery] = useState('');
  const [commandOpen, setCommandOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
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
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const openMenu = useCallback(() => {
    setCommandOpen(false);
    setMenuOpen(true);
  }, []);
  const openCommand = useCallback(() => {
    setMenuOpen(false);
    setCommandOpen(true);
  }, []);

  // Navigating (including back/forward) always dismisses the mobile menu.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const runSearch = (value) => {
    const term = value.trim();
    setQuery(term);
    navigate(`/posts?q=${encodeURIComponent(term)}`);
  };

  useEffect(() => {
    function handleKeyDown(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setMenuOpen(false);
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
            <Link to="/" className="shell-mobile-brand" aria-label={t('appName')}>
              <Icon name="sparkles" size={20} />
              <span className="shell-mobile-brand-text">{t('appName')}</span>
            </Link>
            <button
              type="button"
              className="shell-search shell-search-trigger"
              title={t('ux.searchPosts')}
              aria-label={t('ux.searchPosts')}
              aria-keyshortcuts="Control+K Meta+K"
              onClick={openCommand}
            >
              <Icon name="search" size={18} />
              <span className="shell-search-text">{query || t('ux.searchPlaceholder')}</span>
              <span className="shell-search-action">
                <Icon name="arrowRight" size={16} />
                <span>{t('ux.searchPosts')}</span>
              </span>
            </button>
            <div className="shell-actions">
              <LanguageSwitcher />
              <div className="shell-notifications"><NotificationBell /></div>
              {user ? (
                <UserMenu user={user} logout={logout} logoutAll={logoutAll} />
              ) : (
                <div className="shell-auth">
                  <Link className="nav-link" to="/login">{t('nav.login')}</Link>
                  <Link to="/register" className="btn">{t('nav.register')}</Link>
                </div>
              )}
            </div>
          </header>
          <VerifyBanner />
          <main className="page" id="main-content"><Outlet /></main>
        </div>
      </div>
      <ShellBottomNav links={mobileLinks} onMenu={openMenu} menuOpen={menuOpen} />
      <MobileNavSheet open={menuOpen} onClose={closeMenu} onSearch={openCommand} groups={groups} signedIn={!!user} />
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

import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { hasRole, MODERATION_ROLES, useAuth } from '../auth/AuthContext';
import { buildNavGroups, EXACT_NAV_PATHS } from '../config/navigation';
import LanguageSwitcher from './LanguageSwitcher';
import NotificationBell from '../features/notifications/NotificationBell';
import TutorialBanner from './TutorialBanner';
import VerifyBanner from './VerifyBanner';
import DevRoleSwitcher from './DevRoleSwitcher';

const activeClass = ({ isActive }) => (isActive ? 'nav-link active' : 'nav-link');

export default function Layout() {
  const { user, logout, hasRole: canRole } = useAuth();
  const { t } = useTranslation();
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
  };
  const groups = buildNavGroups({ t, permissions });
  const closeMenu = () => setMenuOpen(false);
  return (
    <>
      <a className="skip-link" href="#main-content">{t('ux.skip')}</a>
      <header className="top">
        <Link to="/" className="brand" onClick={closeMenu}>{t('appName')}</Link>
        <nav className="main-nav" aria-label={t('ux.primaryNav')}>
          {groups.map((group) => (
            <div className="nav-group" key={group.key}>
              <span className="nav-label">{group.label}</span>
              {group.links.map((link) => (
                <NavLink key={link.to} to={link.to} end={EXACT_NAV_PATHS.has(link.to)} className={activeClass}>{link.label}</NavLink>
              ))}
            </div>
          ))}
        </nav>
        <details
          className="mobile-nav"
          open={menuOpen}
          onToggle={(event) => setMenuOpen(event.target.open)}
        >
          <summary>{t('ux.menu')}</summary>
          <nav aria-label={t('ux.primaryNav')}>
            {groups.map((group) => (
              <div className="nav-group" key={group.key}>
                <span className="nav-label">{group.label}</span>
                {group.links.map((link) => (
                  <NavLink key={link.to} to={link.to} end={EXACT_NAV_PATHS.has(link.to)} className={activeClass} onClick={closeMenu}>{link.label}</NavLink>
                ))}
              </div>
            ))}
          </nav>
        </details>
        <div className="right">
          <DevRoleSwitcher />
          <LanguageSwitcher />
          {user ? (
            <>
              <NotificationBell />
              <button className="ghost" onClick={logout}>{t('nav.logout')}</button>
            </>
          ) : (
            <>
              <Link className="nav-link" to="/login">{t('nav.login')}</Link>
              <Link to="/register" className="btn">{t('nav.register')}</Link>
            </>
          )}
        </div>
      </header>
      <VerifyBanner />
      <TutorialBanner />
      <main className="page" id="main-content"><Outlet /></main>
    </>
  );
}

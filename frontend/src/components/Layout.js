import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { hasRole, MODERATION_ROLES, useAuth } from '../auth/AuthContext';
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
  const isCreator = can('creator');
  const canManageItems = isCreator || can('admin');
  const isAdmin = can('admin');
  const canModerate = MODERATION_ROLES.some((role) => can(role));
  const canManageForum = isAdmin || can('moderator') || can('forum_moderator') || can('forum_owner');
  const groups = [
    {
      label: t('ux.discover'),
      links: [
        ['/', t('nav.home')],
        ['/tiers', t('links.tiers')],
        ['/items', t('links.items')],
        ['/ads/active', t('links.activeAds')],
      ],
    },
    {
      label: t('ux.community'),
      links: [
        ['/feed', t('links.feed')],
        ['/posts', t('links.posts')],
        ['/forum', t('links.forum')],
        ['/forum/threads', t('links.forumThreads')],
      ],
    },
    {
      label: t('ux.create'),
      links: [
        ...(isCreator ? [['/creator/tiers', t('links.creatorTiers')]] : []),
        ...(canManageItems ? [['/creator/items', t('links.creatorItems')]] : []),
        ...(user ? [['/tips', t('links.tips')]] : []),
      ],
    },
    {
      label: t('ux.manage'),
      links: [
        ...(isAdmin ? [['/admin/dashboard', t('links.dashboard')]] : []),
        ...(canManageForum ? [['/forum', t('links.forumManage')]] : []),
        ...(canModerate ? [['/moderation', t('links.moderation')]] : []),
      ],
    },
    {
      label: t('ux.account'),
      links: [
        ...(user ? [['/profile', t('nav.profile')]] : []),
        ...(user ? [['/settings', t('nav.settings')]] : []),
        ...(user ? [['/subscriptions/me', t('links.subscriptions')]] : []),
        ...(user ? [['/purchases/me', t('links.purchases')]] : []),
        ...(user ? [['/skins', t('links.skins')]] : []),
        ...(isAdmin ? [['/admin/ads', t('links.adminAds')]] : []),
        ...(isAdmin ? [['/admin/users', t('links.adminUsers')]] : []),
      ],
    },
  ].filter((group) => group.links.length > 0);
  const closeMenu = () => setMenuOpen(false);
  return (
    <>
      <a className="skip-link" href="#main-content">{t('ux.skip')}</a>
      <header className="top">
        <Link to="/" className="brand" onClick={closeMenu}>{t('appName')}</Link>
        <nav className="main-nav" aria-label={t('ux.primaryNav')}>
          {groups.map((group) => (
            <div className="nav-group" key={group.label}>
              <span className="nav-label">{group.label}</span>
              {group.links.map(([to, label]) => (
                <NavLink key={to} to={to} end={to === '/'} className={activeClass}>{label}</NavLink>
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
              <div className="nav-group" key={group.label}>
                <span className="nav-label">{group.label}</span>
                {group.links.map(([to, label]) => (
                  <NavLink key={to} to={to} end={to === '/'} className={activeClass} onClick={closeMenu}>{label}</NavLink>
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

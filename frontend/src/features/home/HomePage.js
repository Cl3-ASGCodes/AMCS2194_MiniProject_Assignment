import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { hasRole, useAuth } from '../../auth/AuthContext';
import DiscoveryShelves from '../../components/DiscoveryShelves';
import Icon from '../../components/Icon';
import { Hero, Shelf } from '../../components/ui';

const LANDING_ROUTES = { home: '/', profile: '/profile', settings: '/settings', reports: '/reports' };

export default function HomePage() {
  const { t } = useTranslation();
  const { user, status } = useAuth();
  const [redirectTo, setRedirectTo] = useState(null);
  useEffect(() => {
    if (status !== 'authed' || !user) return;
    const selected = user.landingPageConfig?.defaultPage || 'home';
    const destination = LANDING_ROUTES[selected] || '/';
    if (destination === '/') return;

    const key = `acg:landing-redirected:${user.id}`;
    try {
      if (window.sessionStorage.getItem(key) === '1') return;
      window.sessionStorage.setItem(key, '1');
      setRedirectTo(destination);
    } catch {
      // If session storage is unavailable, avoid repeatedly redirecting the user.
    }
  }, [status, user]);

  if (redirectTo) return <Navigate to={redirectTo} replace />;

  const isCreator = hasRole(user, 'creator');
  const isAdmin = hasRole(user, 'admin');
  const canManageItems = isCreator || isAdmin;
  const quickLinks = [
    ['/tiers', t('links.tiers'), t('ux.explore'), 'sparkles'],
    ['/items', t('links.items'), t('ux.explore'), 'market'],
    ['/feed', t('links.feed'), t('ux.connect'), 'feed'],
    ...(user ? [['/tips', t('links.tips'), t('ux.supportTitle'), 'gift']] : []),
    ...(isCreator ? [['/tiers?creatorId=self&manage=1', t('links.creatorTiers'), t('ux.manage'), 'studio']] : []),
    ...(canManageItems ? [['/items?creatorId=self&manage=1', t('links.creatorItems'), t('ux.manage'), 'skin']] : []),
    ...(isAdmin ? [['/admin/ads', t('links.adminAds'), t('ux.manage'), 'chart']] : []),
  ];
  return (
    <>
      <Hero
        eyebrow={t('ux.homeKicker')}
        title={t('ux.homeTitle')}
        description={t('ux.homeText')}
        actions={(
          user
            ? <Link className="btn" to="/profile">{t('nav.profile')}</Link>
            : <Link className="btn" to="/register">{t('nav.register')}</Link>
        )}
      />
      <Shelf title={t('ux.quickActions')}>
        <div className="quick-grid home-quick-grid">
          {quickLinks.map(([to, label, category, icon]) => (
            <Link className="quick-card" key={to} to={to}>
              <span className="quick-icon" aria-hidden="true"><Icon name={icon} size={20} /></span>
              <div>
                <p className="eyebrow">{category}</p>
                <h3>{label}</h3>
                <p>{t('common.view')} <Icon name="arrowRight" size={14} /></p>
              </div>
            </Link>
          ))}
        </div>
      </Shelf>
      <DiscoveryShelves />
      <section className="fee-note">
        <strong>{t('ux.creatorFeeTitle')}</strong>
        <span>{t('ux.creatorFeeText')}</span>
      </section>
    </>
  );
}

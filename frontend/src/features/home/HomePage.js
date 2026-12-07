import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { hasRole, MODERATION_ROLES, useAuth } from '../../auth/AuthContext';
import { debugToolsEnabled } from '../../config/features';
import DiscoveryShelves from '../../components/DiscoveryShelves';
import Icon from '../../components/Icon';
import { DataTable, Hero, Shelf, StatusBadge } from '../../components/ui';

const MODULES = [
  ['modules.auth', null, true, null],
  ['modules.users', '/profile', true, 'user'],
  ['modules.uploads', null, true, null],
  ['modules.notifications', null, true, null],
  ['modules.marketplace', '/items', true, null],
  ['modules.postsFeed', '/feed', true, null],
  ['modules.forum', '/forum', true, null],
  ['modules.admin', '/admin/ads', true, 'admin'],
  ['modules.skins', '/skins', true, 'user'],
  ['modules.ads', '/ads/active', true, null, true],
  ['modules.artwork', null, false, null],
  ['modules.reader', null, false, null],
  ['modules.reports', '/moderation', true, MODERATION_ROLES],
  ['modules.chat', null, false, null],
];

export default function HomePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const isCreator = hasRole(user, 'creator');
  const isAdmin = hasRole(user, 'admin');
  const devAds = isAdmin && debugToolsEnabled();
  const canManageItems = isCreator || isAdmin;
  const moduleAllowed = (role) => {
    if (!role) return true;
    const roles = Array.isArray(role) ? role : [role];
    if (roles.includes('user')) return Boolean(user);
    return roles.some((name) => hasRole(user, name));
  };
  const visibleModules = MODULES.filter(([, , , role, devOnly]) => (!devOnly || devAds) && moduleAllowed(role));
  const quickLinks = [
    ['/tiers', t('links.tiers'), t('ux.explore')],
    ['/items', t('links.items'), t('ux.explore')],
    ['/feed', t('links.feed'), t('ux.connect')],
    ...(user ? [['/tips', t('links.tips'), t('ux.supportTitle')]] : []),
    ...(isCreator ? [['/creator/tiers', t('links.creatorTiers'), t('ux.manage')]] : []),
    ...(canManageItems ? [['/creator/items', t('links.creatorItems'), t('ux.manage')]] : []),
    ...(isAdmin ? [['/admin/ads', t('links.adminAds'), t('ux.manage')]] : []),
  ];
  const moduleColumns = [
    {
      key: 'name',
      label: t('common.details'),
      render: ([name, path]) => (path ? <Link to={path}>{t(name)}</Link> : t(name)),
    },
    {
      key: 'status',
      label: t('common.status'),
      render: ([, , delivered]) => (
        <span className="module-status">
          <span className={`module-dot ${delivered ? '' : 'planned'}`} aria-hidden="true" />
          <StatusBadge tone={delivered ? 'success' : 'neutral'}>{delivered ? t('ux.delivered') : t('ux.planned')}</StatusBadge>
        </span>
      ),
    },
  ];
  return (
    <>
      <Hero
        eyebrow={t('ux.homeKicker')}
        title={t('ux.homeTitle')}
        description={t('ux.homeText')}
        actions={(
          <>
            {user
              ? <Link className="btn" to="/profile">{t('nav.profile')}</Link>
              : <Link className="btn" to="/register">{t('nav.register')}</Link>}
            <StatusBadge tone="success">{t('ux.delivered')}</StatusBadge>
          </>
        )}
      />
      <Shelf title={t('ux.quickActions')}>
        <div className="quick-grid">
          {quickLinks.map(([to, label, category]) => (
            <Link className="quick-card" key={to} to={to}>
              <span className="quick-icon" aria-hidden="true">{label.slice(0, 1)}</span>
              <div>
                <p className="eyebrow">{category}</p>
                <h3>{label}</h3>
                <p>{t('common.view')} <Icon name="arrowRight" size={14} /></p>
              </div>
            </Link>
          ))}
        </div>
      </Shelf>
      <DiscoveryShelves showActiveAds={devAds} />
      <Shelf title={t('moduleHome.intro')} description={t('home.intro')}>
        <DataTable
          className="module-table"
          rowKey={([name]) => name}
          columns={moduleColumns}
          rows={visibleModules}
        />
      </Shelf>
      <section className="fee-note">
        <strong>{t('ux.creatorFeeTitle')}</strong>
        <span>{t('ux.creatorFeeText')}</span>
      </section>
    </>
  );
}

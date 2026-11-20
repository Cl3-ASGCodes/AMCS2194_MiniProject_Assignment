import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthContext';
import { PageHeader, Shelf, StatusBadge } from '../../components/ui';

const MODULES = [
  ['modules.auth', null],
  ['modules.users', '/profile'],
  ['modules.uploads', null],
  ['modules.notifications', null],
  ['modules.marketplace', '/items'],
  ['modules.postsFeed', '/feed'],
  ['modules.forum', '/forum'],
  ['modules.admin', '/admin/ads'],
  ['modules.skins', '/skins'],
  ['modules.ads', '/ads/active'],
  ['modules.artwork', null],
  ['modules.reader', null],
  ['modules.reports', null],
  ['modules.chat', null],
];

export default function HomePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const isCreator = user?.role === 'creator';
  const canManageItems = isCreator || user?.role === 'admin';
  const isAdmin = user?.role === 'admin';
  const quickLinks = [
    ['/tiers', t('links.tiers'), t('ux.explore')],
    ['/items', t('links.items'), t('ux.explore')],
    ['/feed', t('links.feed'), t('ux.connect')],
    ...(user ? [['/tips', t('links.tips'), t('ux.supportTitle')]] : []),
    ...(isCreator ? [['/creator/tiers', t('links.creatorTiers'), t('ux.manage')]] : []),
    ...(canManageItems ? [['/creator/items', t('links.creatorItems'), t('ux.manage')]] : []),
    ...(isAdmin ? [['/admin/ads', t('links.adminAds'), t('ux.manage')]] : []),
  ];
  return (
    <>
      <PageHeader
        eyebrow={t('ux.homeKicker')}
        title={t('ux.homeTitle')}
        description={t('ux.homeText')}
        actions={user ? <Link className="btn" to="/profile">{t('nav.profile')}</Link> : <Link className="btn" to="/register">{t('nav.register')}</Link>}
      />
      <section className="card profile-hero">
        <div>
          <h2>{t('moduleHome.intro')}</h2>
          <p className="muted">{t('home.intro')}</p>
        </div>
        <StatusBadge tone="success">{t('ux.delivered')}</StatusBadge>
      </section>
      <Shelf title={t('home.ready')}>
        <div className="card-grid">
          {quickLinks.map(([to, label, category]) => (
            <Link className="card" key={to} to={to}>
              <p className="eyebrow">{category}</p>
              <h3>{label}</h3>
              <span className="muted">{t('common.view')} →</span>
            </Link>
          ))}
        </div>
      </Shelf>
      <Shelf title={t('moduleHome.intro')} description={t('home.intro')}>
        <div className="card-grid">
          {MODULES.map(([name, path]) => (
            <div className="card" key={name}>
              <StatusBadge tone={path ? 'success' : 'neutral'}>{path ? t('ux.delivered') : t('ux.planned')}</StatusBadge>
              <h3>{t(name)}</h3>
              {path && <Link className="link" to={path}>{t('common.view')}</Link>}
            </div>
          ))}
        </div>
      </Shelf>
    </>
  );
}

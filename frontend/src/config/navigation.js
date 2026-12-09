export const EXACT_NAV_PATHS = new Set(['/', '/forum']);

export const railLinkClass = ({ isActive }) => (isActive ? 'nav-link shell-rail-link active' : 'nav-link shell-rail-link');

export function buildNavGroups({ t, permissions }) {
  const { signedIn, verified, creator, manageItems, admin, moderate, debug } = permissions;
  return [
    {
      key: 'explore',
      label: t('ux.explore'),
      icon: 'compass',
      links: [
        { to: '/', label: t('nav.home'), icon: 'home' },
        { to: '/library', label: t('nav.library', 'Library'), icon: 'book' },
        { to: '/artworks', label: t('nav.gallery', 'Gallery'), icon: 'image' },
        { to: '/tiers', label: t('links.tiers'), icon: 'sparkles' },
        { to: '/items', label: t('links.items'), icon: 'market' },
      ],
    },
    {
      key: 'community',
      label: t('ux.community'),
      icon: 'forum',
      links: [
        { to: '/feed', label: t('links.feed'), icon: 'feed' },
        { to: '/posts', label: t('links.posts'), icon: 'image' },
        { to: '/forum', label: t('links.forum'), icon: 'forum' },
        { to: '/forum/threads', label: t('links.forumThreads'), icon: 'comment' },
      ],
    },
    {
      key: 'mySpace',
      label: t('ux.mySpace'),
      icon: 'profile',
      links: [
        ...(signedIn ? [{ to: '/profile', label: t('nav.profile'), icon: 'profile' }] : []),
        ...(signedIn ? [{ to: '/messages', label: t('nav.messages', 'Messages'), icon: 'comment' }] : []),
        ...(signedIn ? [{ to: '/reports', label: t('links.reports', 'Reports'), icon: 'shield' }] : []),
        ...(signedIn ? [{ to: '/settings', label: t('nav.settings'), icon: 'settings' }] : []),
        ...(signedIn && verified ? [{ to: '/subscriptions/me', label: t('links.subscriptions'), icon: 'wallet' }] : []),
        ...(signedIn && verified ? [{ to: '/purchases/me', label: t('links.purchases'), icon: 'receipt' }] : []),
        ...(signedIn && verified ? [{ to: '/skins', label: t('links.skins'), icon: 'skin' }] : []),
        ...(creator && verified ? [{ to: '/creator/dashboard', label: t('social.creatorDashboard'), icon: 'chart' }] : []),
        ...(creator && verified ? [{ to: '/creator/content', label: t('nav.creatorContent', 'Content Hub'), icon: 'image' }] : []),
        ...(creator && verified ? [{ to: '/creator/tiers', label: t('links.creatorTiers'), icon: 'star' }] : []),
        ...(manageItems && verified ? [{ to: '/creator/items', label: t('links.creatorItems'), icon: 'market' }] : []),
      ],
    },
    {
      key: 'operations',
      label: t('ux.operations'),
      icon: 'shield',
      links: [
        ...(admin ? [{ to: '/admin/dashboard', label: t('links.dashboard'), icon: 'chart' }] : []),
        ...(admin ? [{ to: '/admin/ads', label: t('links.adminAds'), icon: 'chart' }] : []),
        ...(admin ? [{ to: '/admin/users', label: t('links.adminUsers'), icon: 'users' }] : []),
        ...(moderate && verified ? [{ to: '/moderation', label: t('links.moderation'), icon: 'shield' }] : []),
      ],
    },
    {
      key: 'debug',
      label: t('ux.debug'),
      icon: 'settings',
      links: [
        ...(debug && admin ? [{ to: '/ads/active', label: t('links.activeAds'), icon: 'chart' }] : []),
        ...(debug && admin ? [{ to: '/tips', label: t('links.tips'), icon: 'gift' }] : []),
      ],
    },
  ].filter((group) => group.links.length > 0);
}

// Phones keep only four primary destinations in the bottom bar; every other
// destination (Library, Gallery, Tiers, Messages, Settings, creator/admin
// tools, ...) lives in the Menu sheet, which renders the same groups as the
// desktop rail — so no functionality is phone-only unreachable.
export function buildMobileNav({ t }) {
  return [
    { to: '/', label: t('nav.home'), icon: 'home' },
    { to: '/feed', label: t('links.feed'), icon: 'feed' },
    { to: '/forum', label: t('links.forum'), icon: 'forum' },
    { to: '/items', label: t('links.items'), icon: 'market' },
  ];
}

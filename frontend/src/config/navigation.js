export const EXACT_NAV_PATHS = new Set(['/', '/forum']);

export function buildNavGroups({ t, permissions }) {
  const { signedIn, verified, creator, manageItems, admin, moderate } = permissions;
  return [
    {
      key: 'explore',
      label: t('ux.explore'),
      links: [
        { to: '/', label: t('nav.home') },
        { to: '/tiers', label: t('links.tiers') },
        { to: '/items', label: t('links.items') },
        { to: '/ads/active', label: t('links.activeAds') },
      ],
    },
    {
      key: 'community',
      label: t('ux.community'),
      links: [
        { to: '/feed', label: t('links.feed') },
        { to: '/posts', label: t('links.posts') },
        { to: '/forum', label: t('links.forum') },
        { to: '/forum/threads', label: t('links.forumThreads') },
      ],
    },
    {
      key: 'mySpace',
      label: t('ux.mySpace'),
      links: [
        ...(signedIn ? [{ to: '/profile', label: t('nav.profile') }] : []),
        ...(signedIn ? [{ to: '/settings', label: t('nav.settings') }] : []),
        ...(signedIn && verified ? [{ to: '/subscriptions/me', label: t('links.subscriptions') }] : []),
        ...(signedIn && verified ? [{ to: '/purchases/me', label: t('links.purchases') }] : []),
        ...(signedIn && verified ? [{ to: '/skins', label: t('links.skins') }] : []),
        ...(signedIn && verified ? [{ to: '/tips', label: t('links.tips') }] : []),
        ...(creator && verified ? [{ to: '/creator/dashboard', label: t('social.creatorDashboard') }] : []),
        ...(creator && verified ? [{ to: '/creator/tiers', label: t('links.creatorTiers') }] : []),
        ...(manageItems && verified ? [{ to: '/creator/items', label: t('links.creatorItems') }] : []),
      ],
    },
    {
      key: 'operations',
      label: t('ux.operations'),
      links: [
        ...(admin ? [{ to: '/admin/dashboard', label: t('links.dashboard') }] : []),
        ...(admin ? [{ to: '/admin/ads', label: t('links.adminAds') }] : []),
        ...(admin ? [{ to: '/admin/users', label: t('links.adminUsers') }] : []),
        ...(moderate && verified ? [{ to: '/moderation', label: t('links.moderation') }] : []),
      ],
    },
  ].filter((group) => group.links.length > 0);
}

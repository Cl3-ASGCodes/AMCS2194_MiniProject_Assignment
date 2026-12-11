import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './Layout';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));
jest.mock('../auth/AuthContext', () => ({
  hasRole: (user, role) => (user?.roles || []).includes(role),
  MODERATION_ROLES: ['admin', 'moderator', 'post_moderator', 'forum_moderator', 'forum_owner'],
  useAuth: jest.fn(),
}));
jest.mock('./LanguageSwitcher', () => () => <div />);
jest.mock('./TutorialBanner', () => () => <div />);
jest.mock('./VerifyBanner', () => () => <div />);
jest.mock('../features/notifications/NotificationBell', () => () => <div />);

import { useAuth } from '../auth/AuthContext';

describe('Layout navigation', () => {
  const originalFlag = process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER;

  const renderLayout = (path = '/') => render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Layout />
    </MemoryRouter>,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER;
    useAuth.mockReturnValue({ user: null, logout: jest.fn() });
  });

  afterEach(() => {
    if (originalFlag === undefined) delete process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER;
    else process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER = originalFlag;
  });

  it('shows public Explore and Community groups for anonymous visitors', () => {
    renderLayout();
    expect(screen.getAllByText('ux.explore').length).toBeGreaterThan(0);
    expect(screen.getAllByText('ux.community').length).toBeGreaterThan(0);
    expect(screen.queryByText('ux.mySpace')).toBeNull();
    expect(screen.queryByText('ux.operations')).toBeNull();
    expect(screen.getAllByText('nav.home').length).toBeGreaterThan(0);
    expect(screen.getByText('nav.login')).toBeTruthy();
    expect(screen.queryByText('links.activeAds')).toBeNull();
  });

  it('moves personal and creator links into My space for verified users', () => {
    useAuth.mockReturnValue({ user: { id: 1, roles: ['user', 'creator'], accountStatus: 'active' }, logout: jest.fn() });
    renderLayout();
    expect(screen.getAllByText('ux.mySpace').length).toBeGreaterThan(0);
    ['nav.profile', 'nav.settings', 'links.subscriptions', 'links.purchases', 'links.skins', 'social.creatorDashboard'].forEach((key) => {
      expect(screen.getAllByText(key).length).toBeGreaterThan(0);
    });
    expect(screen.queryByText('links.creatorTiers')).toBeNull();
    expect(screen.queryByText('links.creatorItems')).toBeNull();
    expect(screen.queryByText('nav.creatorContent')).toBeNull();
    expect(screen.queryByText('links.tips')).toBeNull();
    expect(screen.queryByText('ux.debug')).toBeNull();
    expect(screen.queryByText('links.dashboard')).toBeNull();
  });

  it('shows only the Creator Dashboard link to normal verified users without the creator role', () => {
    useAuth.mockReturnValue({ user: { id: 7, roles: ['user'], accountStatus: 'active' }, logout: jest.fn() });
    renderLayout();
    expect(screen.getAllByText('social.creatorDashboard').length).toBeGreaterThan(0);
    expect(screen.getAllByText('social.creatorDashboard')[0].closest('a').getAttribute('href')).toBe('/creator/dashboard');
    expect(screen.queryByText('nav.creatorContent')).toBeNull();
    expect(screen.queryByText('links.creatorTiers')).toBeNull();
    expect(screen.queryByText('links.creatorItems')).toBeNull();
  });

  it('hides verified-only links from unverified users', () => {
    useAuth.mockReturnValue({ user: { id: 2, roles: ['user'], accountStatus: 'pending' }, logout: jest.fn() });
    renderLayout();
    expect(screen.getAllByText('nav.profile').length).toBeGreaterThan(0);
    ['links.subscriptions', 'links.purchases', 'links.skins', 'links.tips', 'links.creatorTiers', 'links.creatorItems', 'links.moderation'].forEach((key) => {
      expect(screen.queryByText(key)).toBeNull();
    });
  });

  it('groups admin links under Operations without duplicating forum management', () => {
    useAuth.mockReturnValue({ user: { id: 3, roles: ['admin'], accountStatus: 'active' }, logout: jest.fn() });
    renderLayout();
    expect(screen.getAllByText('ux.operations').length).toBeGreaterThan(0);
    ['links.dashboard', 'links.adminAds', 'links.adminUsers', 'links.moderation'].forEach((key) => {
      expect(screen.getAllByText(key).length).toBeGreaterThan(0);
    });
    expect(screen.queryByText('links.forumManage')).toBeNull();
  });

  it('shows Debug with dev-only pages only for admins when the dev role switcher is enabled', () => {
    process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER = '1';
    useAuth.mockReturnValue({ user: { id: 4, roles: ['admin'], accountStatus: 'active' }, logout: jest.fn() });
    renderLayout();

    expect(screen.getAllByText('ux.debug').length).toBeGreaterThan(0);
    expect(screen.getAllByText('links.activeAds')[0].closest('a').getAttribute('href')).toBe('/ads/active');
    expect(screen.getAllByText('links.tips')[0].closest('a').getAttribute('href')).toBe('/tips');
  });

  it('hides Debug dev-only pages from non-admins even when the flag is enabled', () => {
    process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER = '1';
    useAuth.mockReturnValue({ user: { id: 6, roles: ['user'], accountStatus: 'active' }, logout: jest.fn() });
    renderLayout();

    expect(screen.queryByText('ux.debug')).toBeNull();
    expect(screen.queryByText('links.activeAds')).toBeNull();
    expect(screen.queryByText('links.tips')).toBeNull();
  });

  it('hides Debug when the dev role switcher flag is off', () => {
    useAuth.mockReturnValue({ user: { id: 5, roles: ['admin'], accountStatus: 'active' }, logout: jest.fn() });
    renderLayout();

    expect(screen.queryByText('ux.debug')).toBeNull();
    expect(screen.queryByText('links.activeAds')).toBeNull();
    expect(screen.queryByText('links.tips')).toBeNull();
  });

  it('uses exact active matching for forum links', () => {
    renderLayout('/forum/threads');
    const forum = screen.getAllByText('links.forum')[0].closest('a');
    const threads = screen.getAllByText('links.forumThreads')[0].closest('a');
    expect(forum.className).not.toContain('active');
    expect(threads.className).toContain('active');
  });

  it('aligns a single command trigger in its own header slot', () => {
    const { container } = renderLayout();
    expect(container.querySelectorAll('.shell-topbar form')).toHaveLength(0);
    expect(container.querySelector('.shell-actions .shell-search')).toBeNull();

    const trigger = screen.getByRole('button', { name: 'ux.searchPosts' });
    expect(trigger.parentElement.className).toContain('shell-topbar');
    expect(trigger.getAttribute('aria-keyshortcuts')).toBe('Control+K Meta+K');
    expect(trigger.textContent).toContain('ux.searchPlaceholder');

    fireEvent.click(trigger);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('renders primary destinations in the mobile bottom nav', () => {
    useAuth.mockReturnValue({
      user: { id: 1, roles: ['user', 'creator'], name: 'Ada Lovelace', accountStatus: 'active' },
      logout: jest.fn(),
    });
    renderLayout('/feed');

    const bottomNav = document.querySelector('.shell-bottom-nav');
    expect(bottomNav).toBeTruthy();
    expect(bottomNav.querySelectorAll('a').length).toBe(4);
    expect(bottomNav.querySelector('a.active').getAttribute('href')).toBe('/feed');
    expect(within(bottomNav).getByRole('button', { name: 'ux.menu' })).toBeTruthy();
  });

  it('opens the menu sheet with every rail destination on mobile', () => {
    useAuth.mockReturnValue({
      user: { id: 1, roles: ['user', 'creator'], name: 'Ada Lovelace', accountStatus: 'active' },
      logout: jest.fn(),
    });
    renderLayout();

    fireEvent.click(within(document.querySelector('.shell-bottom-nav')).getByRole('button', { name: 'ux.menu' }));

    const dialog = screen.getByRole('dialog');
    ['nav.library', 'nav.gallery', 'links.tiers', 'links.items', 'nav.messages', 'nav.profile', 'nav.settings', 'social.creatorDashboard'].forEach((key) => {
      expect(within(dialog).getByText(key).closest('a').getAttribute('href')).toBeTruthy();
    });

    fireEvent.click(within(dialog).getByText('nav.library'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens search from the mobile menu sheet', () => {
    useAuth.mockReturnValue({
      user: { id: 1, roles: ['user'], accountStatus: 'active' },
      logout: jest.fn(),
    });
    renderLayout();

    fireEvent.click(within(document.querySelector('.shell-bottom-nav')).getByRole('button', { name: 'ux.menu' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'ux.searchPosts' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByPlaceholderText('ux.searchPlaceholder')).toBeTruthy();
    expect(within(dialog).queryByText('ux.menu')).toBeNull();
  });

  it('opens the command sheet with the keyboard shortcut and filters navigation', () => {
    useAuth.mockReturnValue({
      user: { id: 1, roles: ['user', 'creator'], name: 'Ada Lovelace', accountStatus: 'active' },
      logout: jest.fn(),
    });
    renderLayout();
    fireEvent.keyDown(document, { key: 'k', metaKey: true });

    const dialog = screen.getByRole('dialog');
    const input = within(dialog).getByPlaceholderText('ux.searchPlaceholder');
    fireEvent.change(input, { target: { value: 'creator' } });

    expect(within(dialog).getByText('social.creatorDashboard')).toBeTruthy();
    expect(within(dialog).queryByText('links.creatorTiers')).toBeNull();
    expect(within(dialog).queryByText('nav.home')).toBeNull();
  });

  it('submits the command search and closes the sheet', () => {
    const Location = () => {
      const location = useLocation();
      return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
    };
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Layout />
        <Routes>
          <Route path="/" element={<div />} />
          <Route path="/posts" element={<Location />} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByTitle('ux.searchPosts'));

    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByPlaceholderText('ux.searchPlaceholder'), { target: { value: 'skin guides' } });
    fireEvent.submit(dialog.querySelector('form'));

    expect(screen.getByTestId('location').textContent).toBe('/posts?q=skin%20guides');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens the user menu and logs out', () => {
    const logout = jest.fn();
    useAuth.mockReturnValue({
      user: { id: 1, roles: ['user'], name: 'Ada Lovelace', accountStatus: 'active' },
      logout,
    });
    renderLayout();

    fireEvent.click(screen.getByRole('button', { name: /Ada Lovelace/ }));
    expect(screen.getByText('nav.logout')).toBeTruthy();

    fireEvent.click(screen.getByText('nav.logout'));
    expect(logout).toHaveBeenCalled();
  });
});

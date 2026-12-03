import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HomePage from './HomePage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));
jest.mock('../../auth/AuthContext', () => ({
  hasRole: (user, role) => (user?.roles || []).includes(role),
  useAuth: jest.fn(),
}));
jest.mock('../../components/DiscoveryShelves', () => () => null);

import { useAuth } from '../../auth/AuthContext';

describe('HomePage', () => {
  const originalFlag = process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER;

  const renderPage = () => render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <HomePage />
    </MemoryRouter>,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER;
  });

  afterEach(() => {
    if (originalFlag === undefined) delete process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER;
    else process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER = originalFlag;
  });

  it('shows admin and item-management links from effective roles', () => {
    useAuth.mockReturnValue({ user: { id: 1, roles: ['admin'] } });
    renderPage();
    expect(screen.getAllByText('modules.admin').length).toBeGreaterThan(0);
    expect(screen.getAllByText('links.adminAds').length).toBeGreaterThan(0);
    expect(screen.getAllByText('links.creatorItems').length).toBeGreaterThan(0);
  });

  it('links delivered reports for scoped forum roles', () => {
    useAuth.mockReturnValue({ user: { id: 3, roles: ['user', 'forum_owner'] } });
    renderPage();
    expect(screen.getByText('modules.reports').closest('a').getAttribute('href')).toBe('/moderation');
  });

  it('hides role-gated links for ordinary users', () => {
    useAuth.mockReturnValue({ user: { id: 2, roles: ['user'] } });
    renderPage();
    expect(screen.queryByText('modules.admin')).toBeNull();
    expect(screen.queryByText('links.adminAds')).toBeNull();
    expect(screen.queryByText('links.creatorTiers')).toBeNull();
    expect(screen.getAllByText('links.feed').length).toBeGreaterThan(0);
    expect(screen.queryByText('modules.ads')).toBeNull();
  });

  it('shows the Active Ads module only for admins when the dev flag is enabled', () => {
    process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER = '1';
    useAuth.mockReturnValue({ user: { id: 4, roles: ['admin'] } });
    renderPage();
    expect(screen.getByText('modules.ads').closest('a').getAttribute('href')).toBe('/ads/active');
  });

  it('keeps the Active Ads module hidden for admins when the dev flag is off', () => {
    useAuth.mockReturnValue({ user: { id: 5, roles: ['admin'] } });
    renderPage();
    expect(screen.queryByText('modules.ads')).toBeNull();
  });
});

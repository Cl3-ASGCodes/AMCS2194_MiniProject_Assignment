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
  const renderPage = () => render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <HomePage />
    </MemoryRouter>,
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows admin and item-management quick links from effective roles', () => {
    useAuth.mockReturnValue({ user: { id: 1, roles: ['admin'] } });
    renderPage();
    expect(screen.getByText('links.adminAds').closest('a').getAttribute('href')).toBe('/admin/ads');
    expect(screen.getByText('links.creatorItems').closest('a').getAttribute('href')).toBe('/items?creatorId=self&manage=1');
  });

  it('does not render the module inventory table', () => {
    useAuth.mockReturnValue({ user: { id: 3, roles: ['user', 'forum_owner'] } });
    renderPage();
    expect(screen.queryByText('moduleHome.intro')).toBeNull();
    expect(screen.queryByText('modules.reports')).toBeNull();
    expect(screen.queryByText('modules.ads')).toBeNull();
  });

  it('hides role-gated links for ordinary users', () => {
    useAuth.mockReturnValue({ user: { id: 2, roles: ['user'] } });
    renderPage();
    expect(screen.queryByText('links.adminAds')).toBeNull();
    expect(screen.queryByText('links.creatorTiers')).toBeNull();
    expect(screen.queryByText('links.creatorItems')).toBeNull();
    expect(screen.getByText('links.feed').closest('a').getAttribute('href')).toBe('/feed');
  });

  it('shows the sign-in prompt for guests', () => {
    useAuth.mockReturnValue({ user: null });
    renderPage();
    expect(screen.getByText('nav.register').closest('a').getAttribute('href')).toBe('/register');
    expect(screen.queryByText('links.tips')).toBeNull();
  });
});

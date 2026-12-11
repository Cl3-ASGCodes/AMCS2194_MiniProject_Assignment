import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { CreatorContentRedirect, CreatorManageRedirect } from './CreatorRouteRedirects';

jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));

import { useAuth } from '../../auth/AuthContext';

const renderRedirect = (path, element) => render(
  <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes>
      <Route path={path} element={element} />
      <Route path="/creator/dashboard" element={<span>dashboard-page</span>} />
      <Route path="/tiers" element={<span>tiers-page</span>} />
      <Route path="/items" element={<span>items-page</span>} />
    </Routes>
  </MemoryRouter>,
);

describe('creator route redirects', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuth.mockReturnValue({ user: { id: 9 }, status: 'authed' });
  });

  it('redirects the old Content Hub to the Creator Dashboard', () => {
    renderRedirect('/creator/content', <CreatorContentRedirect />);
    expect(screen.getByText('dashboard-page')).toBeTruthy();
  });

  it('redirects old tier management to the tiers page manage mode', () => {
    renderRedirect('/creator/tiers', <CreatorManageRedirect target="/tiers" />);
    expect(screen.getByText('tiers-page')).toBeTruthy();
  });

  it('redirects old item management to the items page manage mode', () => {
    renderRedirect('/creator/items', <CreatorManageRedirect target="/items" />);
    expect(screen.getByText('items-page')).toBeTruthy();
  });
});

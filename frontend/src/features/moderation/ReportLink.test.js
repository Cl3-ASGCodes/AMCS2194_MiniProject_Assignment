import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ReportLink from './ReportLink';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => fallback || key }),
}));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));

import { useAuth } from '../../auth/AuthContext';

const renderLink = (props, entry = '/artworks/7') => render(
  <MemoryRouter initialEntries={[entry]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <ReportLink targetType="artwork" targetId={7} reportedUser="artist" reportedUserId={3} ownerId={3} {...props} />
  </MemoryRouter>,
);

describe('ReportLink', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuth.mockReturnValue({ user: null });
  });

  it('links to the report form with the target and return path', () => {
    renderLink();

    const link = screen.getByRole('link', { name: 'Report' });
    const href = link.getAttribute('href');
    expect(href).toContain('/reports?targetType=artwork&targetId=7&reportedUser=artist');
    expect(href).toContain(`returnTo=${encodeURIComponent('/artworks/7')}`);
  });

  it('hides itself for the content owner', () => {
    useAuth.mockReturnValue({ user: { id: 3 } });
    renderLink();

    expect(screen.queryByRole('link', { name: 'Report' })).toBeNull();
  });

  it('shows for a signed-in non-owner', () => {
    useAuth.mockReturnValue({ user: { id: 99 } });
    renderLink();

    expect(screen.getByRole('link', { name: 'Report' })).toBeTruthy();
  });

  it('renders nothing without a usable target id', () => {
    renderLink({ targetId: '' });
    expect(screen.queryByRole('link', { name: 'Report' })).toBeNull();
  });
});

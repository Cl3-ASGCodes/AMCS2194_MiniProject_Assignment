import { fireEvent, render, screen } from '@testing-library/react';
import MyContentTabs, { buildMyTabs } from './MyContentTabs';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => (typeof fallback === 'string' ? fallback : key) }),
}));
jest.mock('../../api/client', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../content/ContentManagePanel', () => () => <div>library-panel</div>);
jest.mock('../marketplace/CreatorTierManagePage', () => () => <div>tiers-panel</div>);
jest.mock('../marketplace/CreatorItemManagePage', () => () => <div>items-panel</div>);
jest.mock('./MyArtworksPanel', () => () => <div>gallery-panel</div>);

import api from '../../api/client';
import { useAuth } from '../../auth/AuthContext';

const payloadFor = (path, total) => {
  if (path === '/artworks') return { rows: Array(total).fill({}), meta: { total } };
  return { data: Array(total).fill({}), meta: { total } };
};

const mockCounts = ({ gallery = 0, library = 0, tiers = 0, items = 0 } = {}) => {
  useAuth.mockReturnValue({ user: { id: 9, roles: ['user'], accountStatus: 'active' } });
  api.get.mockImplementation(async (path) => {
    const totals = { '/artworks': gallery, '/contents': library, '/tiers': tiers, '/items': items };
    return { data: payloadFor(path, totals[path] || 0) };
  });
};

describe('MyContentTabs', () => {
  beforeEach(() => jest.clearAllMocks());

  it('builds a tab only for content types the user actually has', () => {
    const t = (key, fallback) => fallback || key;
    expect(buildMyTabs(t, { gallery: 2, library: 0, tiers: 1, items: 0 }).map((tab) => tab.value))
      .toEqual(['myGallery', 'myTiers']);
    expect(buildMyTabs(t, { gallery: 0, library: 0, tiers: 0, items: 0 })).toEqual([]);
  });

  it('shows tabs per owned type, defaults to My Library, and switches panels', async () => {
    mockCounts({ library: 3, tiers: 1 });
    render(<MyContentTabs fallback={<div>fallback-panel</div>} />);

    expect(await screen.findByText('library-panel')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'My Library' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'My Tiers' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'My Gallery' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'My Items' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'My Tiers' }));
    expect(await screen.findByText('tiers-panel')).toBeTruthy();
  });

  it('renders the fallback (no tabs) when the user has no contents at all', async () => {
    mockCounts({});
    render(<MyContentTabs fallback={<div>fallback-panel</div>} />);

    expect(await screen.findByText('fallback-panel')).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
  });
});

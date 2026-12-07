import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DiscoveryShelves from './DiscoveryShelves';
import { clearAsyncSectionCache } from '../hooks/useAsyncSections';
import { ads, items, posts, tiers } from '../api/modules';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));
jest.mock('../api/modules', () => ({
  posts: { list: jest.fn() },
  items: { list: jest.fn() },
  tiers: { list: jest.fn() },
  ads: { listActive: jest.fn() },
}));

const renderShelves = (props = {}) => render(
  <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <DiscoveryShelves {...props} />
  </MemoryRouter>,
);

describe('DiscoveryShelves', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    posts.list.mockResolvedValue({ data: [] });
    items.list.mockResolvedValue({ data: [] });
    tiers.list.mockResolvedValue({ data: [] });
    ads.listActive.mockResolvedValue({ data: [] });
  });

  it('caps each endpoint-backed shelf at six image-led cards', async () => {
    posts.list.mockResolvedValue({
      data: Array.from({ length: 9 }, (_, index) => ({
        id: index + 1,
        postContent: `Post ${index + 1}`,
        mediaUrl: `https://example.test/post-${index + 1}.jpg`,
      })),
    });

    renderShelves();

    await waitFor(() => expect(document.querySelectorAll('.discovery-card').length).toBe(6));
    expect(screen.getAllByRole('heading', { name: 'Post 1' }).length).toBe(1);
    expect(screen.queryByRole('heading', { name: 'Post 7' })).toBeNull();
  });

  it('isolates section failures so other shelves still render with retry', async () => {
    posts.list.mockRejectedValue(new Error('feed unavailable'));
    items.list.mockResolvedValue({ data: [{ id: 1, itemName: 'Art print' }] });

    renderShelves();

    expect(await screen.findByText('Art print')).toBeTruthy();
    expect(await screen.findByText('feed unavailable')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'common.retry' }).length).toBeGreaterThan(0);
  });

  it('only loads and renders the Active Ads shelf when explicitly enabled', async () => {
    renderShelves();
    expect(ads.listActive).not.toHaveBeenCalled();
    expect(screen.queryByText('links.activeAds')).toBeNull();

    renderShelves({ showActiveAds: true });
    await waitFor(() => expect(ads.listActive).toHaveBeenCalled());
    expect(screen.getAllByText('links.activeAds').length).toBeGreaterThan(0);
  });
});

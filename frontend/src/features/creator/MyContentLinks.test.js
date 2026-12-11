import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MyContentLinks, { buildMyLinks } from './MyContentLinks';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => (typeof fallback === 'string' ? fallback : key) }),
}));
jest.mock('../../api/client', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));

import api from '../../api/client';
import { useAuth } from '../../auth/AuthContext';

const payloadFor = (path, total) => {
  if (path === '/artworks') return { rows: Array(total).fill({}), meta: { total } };
  return { data: Array(total).fill({}), meta: { total } };
};

const mockCounts = ({ gallery = 0, library = 0, tiers = 0, items = 0, posts = 0, threads = 0, forums = 0 } = {}) => {
  useAuth.mockReturnValue({ user: { id: 9, roles: ['user'], accountStatus: 'active' } });
  api.get.mockImplementation(async (path) => {
    const totals = {
      '/artworks': gallery,
      '/contents': library,
      '/tiers': tiers,
      '/items': items,
      '/posts': posts,
      '/forum/threads': threads,
      '/forum/categories': forums,
    };
    return { data: payloadFor(path, totals[path] || 0) };
  });
};

describe('MyContentLinks', () => {
  beforeEach(() => jest.clearAllMocks());

  it('builds a link only for content types the user actually has', () => {
    const t = (key, fallback) => fallback || key;
    expect(buildMyLinks(t, { gallery: 2, library: 0, tiers: 1, items: 0, posts: 3, threads: 4, forums: 5 })
      .map((link) => [link.to, link.count])).toEqual([
      ['/artworks?mine=1', 2],
      ['/tiers?creatorId=self&manage=1', 1],
      ['/posts?authorId=self', 3],
      ['/forum/threads?creatorId=self', 4],
      ['/forum?mine=1', 5],
    ]);
    expect(buildMyLinks(t, {})).toEqual([]);
  });

  it('links to each content type on its respective page', async () => {
    mockCounts({ library: 3, posts: 2, forums: 1 });
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <MyContentLinks />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('link', { name: /My contents/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /My contents/ }).getAttribute('href')).toBe('/library?tab=manage');
    expect(screen.getByRole('link', { name: /My Posts/ }).getAttribute('href')).toBe('/posts?authorId=self');
    expect(screen.getByRole('link', { name: /My Forums/ }).getAttribute('href')).toBe('/forum?mine=1');
    expect(screen.queryByRole('link', { name: /My Gallery/ })).toBeNull();
    expect(api.get).toHaveBeenCalledWith('/forum/categories', expect.objectContaining({
      params: expect.objectContaining({ mine: 1 }),
    }));
  });

  it('renders nothing when the user has no contents', async () => {
    mockCounts({});
    const { container } = render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <MyContentLinks />
      </MemoryRouter>,
    );

    await waitFor(() => expect(container.querySelector('a')).toBeNull());
    expect(screen.queryByText('My contents')).toBeNull();
  });
});

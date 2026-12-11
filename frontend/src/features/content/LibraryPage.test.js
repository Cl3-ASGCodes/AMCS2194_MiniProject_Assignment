import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LibraryPage from './LibraryPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => (typeof fallback === 'string' ? fallback : key) }),
}));
jest.mock('../../api/client', () => ({
  __esModule: true,
  default: { get: jest.fn() },
  errorMessage: (err) => err.message,
}));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('./ContentManagePanel', () => () => <div data-testid="content-manage-panel">manage-panel</div>);

import api from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

const content = (overrides = {}) => ({
  id: 1,
  title: 'Skyline Comic',
  contentType: 'comic',
  chapterCount: 2,
  coverUrl: 'https://images.example/cover.png',
  status: 'published',
  isMature: false,
  creator: { id: 3, username: 'artist', displayName: 'Artist' },
  ...overrides,
});

const renderPage = (entry = '/library') => render(
  <MemoryRouter
    initialEntries={[entry]}
    future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
  >
    <LibraryPage />
  </MemoryRouter>,
);

const FACETS = {
  genres: [
    { slug: 'fantasy', name: 'Fantasy', count: 2 },
    { slug: 'mystery', name: 'Mystery', count: 1 },
    { slug: 'drama', name: 'Drama', count: 0 },
  ],
  tags: [
    { slug: 'harbor-noir', name: 'harbor-noir', count: 3 },
    { slug: 'found-family', name: 'found-family', count: 1 },
  ],
};

const facetsResponse = () => ({ data: { data: FACETS } });

const mockList = (rows) => api.get.mockImplementation((url) => (
  url === '/contents/facets'
    ? Promise.resolve(facetsResponse())
    : Promise.resolve({ data: { data: rows, meta: { page: 1, limit: 20, total: rows.length } } })
));

const listResponse = (rows) => ({
  data: { data: rows, meta: { page: 1, limit: 20, total: rows.length } },
});

describe('LibraryPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    useAuth.mockReturnValue({ user: null });
  });

  it('loads the public catalogue on the browse tab', async () => {
    mockList([content()]);

    renderPage();

    expect(await screen.findByText('Skyline Comic')).toBeTruthy();
    expect(screen.getByText(/2 chapters/)).toBeTruthy();
    expect(screen.getByText('Artist')).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith('/contents', expect.objectContaining({
      params: expect.objectContaining({ page: 1, limit: expect.any(Number) }),
    }));
  });

  it('shows the manage panel on the My contents tab for signed-in users', async () => {
    useAuth.mockReturnValue({ user: { id: 9, username: 'creator9' } });
    mockList([content()]);

    renderPage('/library?tab=manage');

    expect(await screen.findByTestId('content-manage-panel')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'My contents' })).toBeTruthy();
  });

  it('loads subscribed and followed creators on the my-library tab', async () => {
    useAuth.mockReturnValue({ user: { id: 9, username: 'reader' } });
    api.get.mockImplementation((url) => {
      if (url === '/contents/facets') return Promise.resolve(facetsResponse());
      if (url === '/contents/library') {
        return Promise.resolve(listResponse([content({ id: 2, title: 'Subscribed Story', contentType: 'novel' })]));
      }
      return Promise.resolve(listResponse([content()]));
    });

    renderPage();

    await screen.findByText('Skyline Comic');
    fireEvent.click(screen.getByRole('tab', { name: 'My library' }));

    expect(await screen.findByText('Subscribed Story')).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith('/contents/library', expect.objectContaining({
      params: expect.objectContaining({ page: 1, limit: expect.any(Number) }),
    }));
  });

  it('honours a deep-linked my-library tab', async () => {
    useAuth.mockReturnValue({ user: { id: 9, username: 'reader' } });
    mockList([content()]);

    renderPage('/library?tab=mine');

    await screen.findByText('Skyline Comic');
    expect(api.get).toHaveBeenCalledWith('/contents/library', expect.anything());
    expect(api.get).not.toHaveBeenCalledWith('/contents', expect.anything());
  });

  it('asks signed-out readers to sign in for their library', async () => {
    renderPage('/library?tab=mine');

    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('/login');
    expect(api.get).not.toHaveBeenCalledWith('/contents/library', expect.anything());
  });

  it('offers a browse action when a signed-in library is empty', async () => {
    useAuth.mockReturnValue({ user: { id: 9, username: 'reader' } });
    mockList([]);

    renderPage('/library?tab=mine');

    expect(await screen.findByText('Nothing here yet. Follow or subscribe to a creator to fill your library.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Browse' })).toBeTruthy();
  });

  it('applies type filters to the request', async () => {
    mockList([content()]);

    renderPage();
    await screen.findByText('Skyline Comic');

    fireEvent.click(screen.getByRole('button', { name: 'Novel' }));

    await waitFor(() => {
      expect(api.get).toHaveBeenLastCalledWith('/contents', expect.objectContaining({
        params: expect.objectContaining({ type: 'novel' }),
      }));
    });
  });

  it('applies a submitted title search to the request', async () => {
    mockList([content()]);

    renderPage();
    await screen.findByText('Skyline Comic');

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'sky' } });
    fireEvent.click(screen.getByRole('button', { name: 'common.apply' }));

    await waitFor(() => {
      expect(api.get).toHaveBeenLastCalledWith('/contents', expect.objectContaining({
        params: expect.objectContaining({ q: 'sky' }),
      }));
    });
  });

  it('applies genre and tag filters from the URL to the request', async () => {
    mockList([content()]);

    renderPage('/library?genre=fantasy&tag=harbor-noir');
    await screen.findByText('Skyline Comic');

    expect(api.get).toHaveBeenCalledWith('/contents', expect.objectContaining({
      params: expect.objectContaining({ genre: 'fantasy', tag: 'harbor-noir' }),
    }));
  });

  it('applies a genre chip filter to the request', async () => {
    mockList([content()]);

    renderPage();
    await screen.findByText('Skyline Comic');

    fireEvent.click(screen.getByRole('button', { name: 'Fantasy' }));

    await waitFor(() => {
      expect(api.get).toHaveBeenLastCalledWith('/contents', expect.objectContaining({
        params: expect.objectContaining({ genre: 'fantasy' }),
      }));
    });
  });

  it('toggles tag filters from chips and from card tags', async () => {
    mockList([content({
      genres: [{ id: 5, name: 'Fantasy', slug: 'fantasy' }],
      tags: [{ id: 9, name: 'found-family', slug: 'found-family' }],
    })]);

    renderPage();
    await screen.findByText('Skyline Comic');
    expect(screen.getAllByRole('button', { name: 'Fantasy' }).length).toBeGreaterThan(0);

    // The card's tag button is the last matching button (after the filter chip).
    const tagButtons = screen.getAllByRole('button', { name: '#found-family' });
    fireEvent.click(tagButtons[tagButtons.length - 1]);

    await waitFor(() => {
      expect(api.get).toHaveBeenLastCalledWith('/contents', expect.objectContaining({
        params: expect.objectContaining({ tag: 'found-family' }),
      }));
    });
  });

  it('falls back to a local cover when a title has no image', async () => {
    mockList([content({ coverUrl: null })]);

    renderPage();

    const cover = await screen.findByAltText('Skyline Comic');
    expect(cover.getAttribute('src')).toMatch(/\/cover-placeholders\/cover-0[1-3]\.svg$/);
  });
});

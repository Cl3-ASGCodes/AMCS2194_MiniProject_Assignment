import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ArtGalleryPage from './ArtGalleryPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => (typeof fallback === 'string' ? fallback : key) }),
}));
jest.mock('../../api/client', () => ({
  __esModule: true,
  default: { get: jest.fn(), delete: jest.fn() },
  errorMessage: (err) => err.message,
}));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));

import api from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

const artwork = (overrides = {}) => ({
  id: 1,
  title: 'Skyline',
  mediaUrl: 'https://images.example/skyline.png',
  tags: 'city, neon',
  creator: { id: 3, username: 'artist', displayName: 'Artist', avatarUrl: '' },
  ...overrides,
});

const renderPage = (entry = '/artworks') => render(
  <MemoryRouter
    initialEntries={[entry]}
    future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
  >
    <ArtGalleryPage />
  </MemoryRouter>,
);

const mockList = (rows, meta = {}) => api.get.mockResolvedValue({
  data: { rows, meta: { page: 1, limit: 12, total: rows.length, hasMore: false, ...meta } },
});

describe('ArtGalleryPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    useAuth.mockReturnValue({ user: null });
  });

  it('renders the artwork image when media is available', async () => {
    mockList([artwork()]);

    renderPage();

    const image = await screen.findByAltText('Skyline');
    expect(image.getAttribute('src')).toBe('https://images.example/skyline.png');
  });

  it('swaps a broken image for a local placeholder', async () => {
    mockList([artwork()]);

    renderPage();

    const image = await screen.findByAltText('Skyline');
    fireEvent.error(image);

    expect(image.getAttribute('src')).toMatch(/\/artwork-placeholders\/art-0[1-6]\.svg$/);
  });

  it('uses a placeholder when an artwork has no media URL', async () => {
    mockList([artwork({ mediaUrl: null })]);

    renderPage();

    const image = await screen.findByAltText('Skyline');
    expect(image.getAttribute('src')).toMatch(/\/artwork-placeholders\/art-0[1-6]\.svg$/);
  });

  it('filters to the signed-in user\'s own artworks with mine=1', async () => {
    useAuth.mockReturnValue({ user: { id: 7, username: 'artist7' } });
    mockList([artwork({ creator: { id: 7, username: 'artist7', displayName: 'Me' } })]);

    renderPage('/artworks?mine=1');

    expect(await screen.findByAltText('Skyline')).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith('/artworks', expect.objectContaining({
      params: expect.objectContaining({ creator: 'artist7' }),
    }));
    expect(screen.getByRole('button', { name: 'My Gallery' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('drives search, tag, sort and page state from the URL', async () => {
    mockList([artwork()]);

    renderPage('/artworks?tag=neon&sort=oldest&page=2');

    await screen.findByAltText('Skyline');
    expect(api.get).toHaveBeenCalledWith('/artworks', expect.objectContaining({
      params: expect.objectContaining({
        tags: 'neon',
        sort: 'createdAt',
        dir: 'asc',
        page: 2,
      }),
    }));
  });

  it('keeps sort and tag filters in the URL when chips are clicked', async () => {
    mockList([artwork()]);

    renderPage();

    await screen.findByAltText('Skyline');
    fireEvent.click(screen.getAllByRole('button', { name: '#city' })[0]);

    await waitFor(() => {
      expect(api.get).toHaveBeenLastCalledWith('/artworks', expect.objectContaining({
        params: expect.objectContaining({ tags: 'city' }),
      }));
    });
  });

  it('opens a lightbox preview from a card', async () => {
    mockList([artwork()]);

    renderPage();

    await screen.findByAltText('Skyline');
    fireEvent.click(screen.getByRole('button', { name: 'Quick view: Skyline' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Skyline')).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: 'View artwork' }).getAttribute('href')).toBe('/artworks/1');
  });

  it('confirms before deleting an artwork owned by the viewer', async () => {
    useAuth.mockReturnValue({ user: { id: 3, username: 'artist' } });
    mockList([artwork()]);
    api.delete.mockResolvedValue({});

    renderPage();

    await screen.findByAltText('Skyline');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Are you sure you want to delete this artwork?')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/artworks/1'));
    expect(await screen.findByText('Artwork deleted.')).toBeTruthy();
  });

  it('does not show owner controls to other viewers', async () => {
    useAuth.mockReturnValue({ user: { id: 99, username: 'someone' } });
    mockList([artwork()]);

    renderPage();

    await screen.findByAltText('Skyline');
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeTruthy();
    expect(screen.getByRole('link', { name: /Artist/ })).toBeTruthy();
  });

  it('renders a fallback label when the creator is missing', async () => {
    mockList([artwork({ creator: null, creatorId: null })]);

    renderPage();

    await screen.findByAltText('Skyline');
    expect(screen.getByText('Unknown artist')).toBeTruthy();
  });
});

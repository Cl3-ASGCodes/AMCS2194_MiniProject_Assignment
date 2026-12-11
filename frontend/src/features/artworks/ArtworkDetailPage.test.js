import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ArtworkDetailPage from './ArtworkDetailPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => fallback || key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  __esModule: true,
  default: { get: jest.fn(), delete: jest.fn() },
  errorMessage: (err) => err.message,
  errorCode: (err) => err?.response?.data?.error?.code,
}));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));

import api from '../../api/client';
import { useAuth } from '../../auth/AuthContext';

const renderPage = (id = 7) => render(
  <MemoryRouter
    initialEntries={[`/artworks/${id}`]}
    future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
  >
    <Routes>
      <Route path="/artworks/:id" element={<ArtworkDetailPage />} />
    </Routes>
  </MemoryRouter>,
);

describe('ArtworkDetailPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuth.mockReturnValue({ user: null });
  });

  it('loads an artwork and renders its details', async () => {
    api.get.mockResolvedValue({
      data: {
        data: {
          id: 7,
          title: 'Skyline',
          description: 'A city at dusk',
          mediaUrl: 'https://cdn.example/x.png',
          tags: 'city, dusk',
          visibility: 'public',
          createdAt: '2026-01-01T00:00:00Z',
          creator: { id: 3, username: 'artist', displayName: 'Artist' },
        },
      },
    });

    renderPage();

    expect(await screen.findAllByText('Skyline')).toHaveLength(2);
    expect(screen.getByText('A city at dusk')).toBeTruthy();
    expect(screen.getByText('#city')).toBeTruthy();
    expect(screen.getAllByText('Artist').length).toBeGreaterThan(0);
    expect(api.get).toHaveBeenCalledWith('/artworks/7');
  });

  const artworkPayload = {
    data: {
      data: {
        id: 7,
        title: 'Skyline',
        description: 'A city at dusk',
        mediaUrl: 'https://cdn.example/x.png',
        tags: 'city',
        visibility: 'public',
        createdAt: '2026-01-01T00:00:00Z',
        creator: { id: 3, username: 'artist', displayName: 'Artist' },
      },
    },
  };

  it('links non-owners to the prefilled report form', async () => {
    useAuth.mockReturnValue({ user: { id: 99 } });
    api.get.mockResolvedValue(artworkPayload);

    renderPage();

    const link = await screen.findByRole('link', { name: 'Report' });
    expect(link.getAttribute('href')).toContain('/reports?targetType=artwork&targetId=7&reportedUser=artist');
  });

  it('hides the report link from the artwork owner', async () => {
    useAuth.mockReturnValue({ user: { id: 3 } });
    api.get.mockResolvedValue(artworkPayload);

    renderPage();

    expect(await screen.findAllByText('Skyline')).toHaveLength(2);
    expect(screen.queryByRole('link', { name: 'Report' })).toBeNull();
  });

  it('shows a not-found state for a missing artwork', async () => {
    api.get.mockRejectedValue({ response: { status: 404, data: { error: { code: 'NOT_FOUND' } } } });

    renderPage(404);

    expect(await screen.findByText('Artwork not found')).toBeTruthy();
  });
});

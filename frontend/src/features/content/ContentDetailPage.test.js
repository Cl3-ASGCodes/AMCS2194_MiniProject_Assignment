import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ContentDetailPage from './ContentDetailPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => (typeof fallback === 'string' ? fallback : key), i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  __esModule: true,
  default: { get: jest.fn() },
  errorCode: (err) => err?.code,
  errorMessage: (err) => err.message,
}));
jest.mock('../../components/ui', () => ({
  ...jest.requireActual('../../components/ui/primitives'),
  AuthorLink: ({ author }) => <span>{author?.displayName || author?.username}</span>,
  PageHeader: ({ title, description, actions }) => (
    <header><h1>{title}</h1><p>{description}</p>{actions}</header>
  ),
  StatePage: ({ title }) => <div><h1>{title}</h1></div>,
  StatusBadge: ({ children }) => <span>{children}</span>,
  formatDate: (value) => String(value || '').slice(0, 10),
}));

import api from '../../api/client';

const tocPayload = {
  content: {
    id: 7,
    title: 'Skyline Harbor',
    description: 'A harbor-noir about found family.',
    contentType: 'comic',
    status: 'published',
    isMature: false,
    coverUrl: null,
    creatorId: 3,
    creator: { id: 3, username: 'aria_creator', displayName: 'Aria Vance' },
    genres: [{ id: 4, name: 'Mystery', slug: 'mystery' }],
    tags: [{ id: 1, name: 'harbor-noir', slug: 'harbor-noir' }, { id: 2, name: 'ongoing', slug: 'ongoing' }],
    updatedAt: '2026-12-01T00:00:00Z',
  },
  chapters: [
    { id: 11, chapterNumber: 1, title: 'The Last Train In', publishedAt: '2026-11-01T00:00:00Z' },
    { id: 12, chapterNumber: 2, title: 'What the Tide Keeps', publishedAt: '2026-12-01T00:00:00Z' },
  ],
};

const renderPage = () => render(
  <MemoryRouter initialEntries={['/contents/7']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes>
      <Route path="/contents/:contentId" element={<ContentDetailPage />} />
    </Routes>
  </MemoryRouter>,
);

describe('ContentDetailPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows cover, synopsis, tags and the chapter list', async () => {
    api.get.mockResolvedValueOnce({ data: { data: tocPayload } });
    renderPage();

    expect(await screen.findByText('A harbor-noir about found family.')).toBeTruthy();
    expect(screen.getByText('#harbor-noir')).toBeTruthy();
    expect(screen.getByText('#ongoing')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Mystery' }).getAttribute('href')).toBe('/library?genre=mystery');
    expect(screen.getByRole('link', { name: '#harbor-noir' }).getAttribute('href')).toBe('/library?tag=harbor-noir');
    expect(screen.getByText(/The Last Train In/)).toBeTruthy();
    expect(screen.getByText(/What the Tide Keeps/)).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith('/contents/7/read');
    const reportLink = screen.getByRole('link', { name: 'Report' });
    expect(reportLink.getAttribute('href')).toContain('/reports?targetType=content&targetId=7&reportedUser=aria_creator');
    expect(reportLink.getAttribute('href')).toContain(`returnTo=${encodeURIComponent('/contents/7')}`);
  });

  it('opens the overlay reader when a chapter is pressed', async () => {
    api.get.mockImplementation((url) => {
      if (url.endsWith('/read')) return Promise.resolve({ data: { data: tocPayload } });
      if (url.endsWith('/chapters/2')) {
        return Promise.resolve({
          data: { data: { chapterNumber: 2, title: 'What the Tide Keeps', pages: [], mediaUrl: null, contentBody: '' } },
        });
      }
      return Promise.reject(new Error(`unexpected ${url}`));
    });
    renderPage();

    fireEvent.click(await screen.findByText(/What the Tide Keeps/));

    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy());
    expect(api.get).toHaveBeenCalledWith('/contents/7/chapters/2', expect.objectContaining({ signal: expect.anything() }));
    // Report entry exists both on the detail page and inside the overlay reader.
    const reportLinks = screen.getAllByRole('link', { name: 'Report' });
    expect(reportLinks.length).toBeGreaterThanOrEqual(2);
    reportLinks.forEach((link) => {
      expect(link.getAttribute('href')).toContain('/reports?targetType=content&targetId=7');
    });
  });
});

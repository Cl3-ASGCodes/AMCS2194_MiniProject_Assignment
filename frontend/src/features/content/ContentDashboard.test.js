import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ContentDashboard from './ContentDashboard';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => (typeof fallback === 'string' ? fallback : key) }),
}));
jest.mock('../../api/client', () => ({
  __esModule: true,
  default: { get: jest.fn(), delete: jest.fn() },
  errorMessage: (err) => err.message,
}));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('./ContentModal', () => ({
  __esModule: true,
  default: ({ content }) => (
    <div data-testid="content-modal">
      {`${content?.title || 'new'}|${(content?.genres || []).map((g) => g.slug).join(',')}|${(content?.tags || []).map((tag) => tag.slug).join(',')}`}
    </div>
  ),
}));
jest.mock('./ChapterModal', () => ({ __esModule: true, default: () => null }));

import api from '../../api/client';
import { useAuth } from '../../auth/AuthContext';

const own = (overrides = {}) => ({
  id: 7,
  title: 'Skyline Harbor',
  contentType: 'comic',
  status: 'published',
  isMature: false,
  creatorId: 9,
  coverUrl: null,
  chapterCount: 3,
  genres: [
    { id: 1, name: 'Mystery', slug: 'mystery' },
    { id: 2, name: 'Drama', slug: 'drama' },
  ],
  tags: [{ id: 3, name: 'harbor-noir', slug: 'harbor-noir' }],
  ...overrides,
});

const renderDashboard = (rows) => {
  useAuth.mockReturnValue({ user: { id: 9, username: 'aria_creator' } });
  api.get.mockResolvedValue({ data: { data: rows } });
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ContentDashboard />
    </MemoryRouter>,
  );
};

describe('ContentDashboard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows genre and tag badges on the creator\'s own rows only', async () => {
    renderDashboard([
      own(),
      own({ id: 8, title: 'Someone Else', creatorId: 3 }),
    ]);

    expect(await screen.findByText('Skyline Harbor')).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith('/contents', { params: { creatorId: 9, limit: 50 } });
    expect(screen.getByText('Mystery')).toBeTruthy();
    expect(screen.getByText('Drama')).toBeTruthy();
    expect(screen.getByText('#harbor-noir')).toBeTruthy();
    expect(screen.queryByText('Someone Else')).toBeNull();
  });

  it('shows draft rows so newly created series are visible in Creator Hub', async () => {
    renderDashboard([own({ id: 10, title: 'Brand New Draft', status: 'draft' })]);

    expect(await screen.findByText('Brand New Draft')).toBeTruthy();
    expect(screen.getByText('draft')).toBeTruthy();
  });

  it('renders cleanly when a row has no genres or tags', async () => {
    renderDashboard([own({ title: 'Untagged', genres: [], tags: [] })]);

    expect(await screen.findByText('Untagged')).toBeTruthy();
    expect(screen.queryByText('Mystery')).toBeNull();
  });

  it('caps tag badges and shows the overflow count', async () => {
    const tags = ['a', 'b', 'c', 'd', 'e', 'f'].map((slug, i) => ({ id: i + 1, name: slug, slug }));
    renderDashboard([own({ tags, genres: [] })]);

    expect(await screen.findByText('Skyline Harbor')).toBeTruthy();
    expect(screen.getByText('#e')).toBeTruthy();
    expect(screen.getByText('+1')).toBeTruthy();
  });

  it('hands the row genres and tags to the edit modal', async () => {
    renderDashboard([own()]);

    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));

    expect(screen.getByTestId('content-modal').textContent).toBe('Skyline Harbor|mystery,drama|harbor-noir');
  });
});

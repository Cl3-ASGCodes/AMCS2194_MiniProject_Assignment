import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import FeedPage from './FeedPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err.message,
}));
jest.mock('../../api/modules', () => ({
  feed: { list: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({
  useAuth: jest.fn(),
}));
jest.mock('../moderation/ReportForm', () => ({ targetType, targetId }) => (
  <button type="button">{`report:${targetType}:${targetId}`}</button>
));

import { feed } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

describe('FeedPage', () => {
  const meta = { page: 1, limit: 20, total: 3, hasMore: false };

  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    useAuth.mockReturnValue({ user: { id: 1, accountStatus: 'active' } });
  });

  afterEach(() => clearAsyncSectionCache());

  const renderPage = () => render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <FeedPage />
    </MemoryRouter>,
  );

  it('switches sort tabs and resets pagination', async () => {
    feed.list.mockImplementation((params) => Promise.resolve({
      data: [{ type: 'post', post: { id: 1, authorId: 2, postContent: 'Feed post' } }],
      meta: { page: params.page, limit: params.limit, total: 40, hasMore: params.page < 2 },
    }));
    renderPage();
    expect(await screen.findByText('Feed post')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'common.next' }));
    await waitFor(() => expect(feed.list).toHaveBeenCalledWith(
      expect.objectContaining({ page: 2, limit: 20 }),
      expect.objectContaining({ signal: expect.anything() }),
    ));

    fireEvent.click(screen.getByRole('tab', { name: 'feed.sortRelevant' }));
    await waitFor(() => expect(feed.list).toHaveBeenCalledWith(
      expect.objectContaining({ sort: 'relevance', page: 1 }),
      expect.objectContaining({ signal: expect.anything() }),
    ));
    expect(screen.getByRole('tab', { name: 'feed.sortRelevant' }).getAttribute('aria-selected')).toBe('true');
  });

  it('renders mixed post and ad envelopes with pagination and scoped reports', async () => {
    feed.list.mockResolvedValue({
      data: [
        { type: 'post', post: { id: 11, authorId: 22, postContent: 'Foreign post' } },
        { type: 'ad', ad: { id: 31, adTitle: 'Sponsored item', adContent: 'Buy now' } },
        { type: 'post', post: { id: 12, authorId: 1, postContent: 'Own post' } },
      ],
      meta,
    });
    renderPage();

    expect(await screen.findByText('Foreign post')).toBeTruthy();
    expect(screen.getByText('Sponsored item')).toBeTruthy();
    expect(screen.getByText('common.pageOf')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'report:feed_post:11' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'report:feed_post:12' })).toBeNull();
  });

  it('shows loading, error with retry, and empty states', async () => {
    feed.list.mockImplementation(() => new Promise(() => {}));
    const { unmount } = renderPage();
    expect(screen.getByRole('status')).toBeTruthy();
    unmount();

    clearAsyncSectionCache();
    feed.list.mockRejectedValueOnce(new Error('feed down'));
    const errorView = renderPage();
    expect(await screen.findByText('feed down')).toBeTruthy();
    feed.list.mockResolvedValueOnce({ data: [], meta });
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(await screen.findByText('feed.empty')).toBeTruthy();
    errorView.unmount();

    clearAsyncSectionCache();
    feed.list.mockResolvedValue({ data: [], meta });
    renderPage();
    expect(await screen.findByText('feed.empty')).toBeTruthy();
  });
});

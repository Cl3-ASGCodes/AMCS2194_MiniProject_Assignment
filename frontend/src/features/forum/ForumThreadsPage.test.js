import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ForumThreadsPage from './ForumThreadsPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err.message,
  fieldErrors: () => ({}),
}));
jest.mock('../../api/modules', () => ({
  forum: {
    listThreads: jest.fn(),
    listCategories: jest.fn(),
    createThread: jest.fn(),
    updateThread: jest.fn(),
    removeThread: jest.fn(),
    moderateThread: jest.fn(),
  },
}));
jest.mock('../../auth/AuthContext', () => ({
  hasRole: (user, role) => (user?.roles || []).includes(role),
  useAuth: jest.fn(),
}));
jest.mock('../moderation/ReportLink', () => ({ targetType, targetId, reportedUserId }) => (
  <a href={`/reports?targetType=${targetType}&targetId=${targetId}&reportedUserId=${reportedUserId}`}>{`report:${targetType}:${targetId}`}</a>
));

import { forum } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

describe('ForumThreadsPage envelope handling', () => {
  const row = {
    id: 4,
    categoryId: 3,
    creatorId: 99,
    title: 'Original title',
    threadBody: '<p>Body</p>',
    moderationStatus: 'visible',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    forum.listThreads.mockResolvedValue({ data: [row], meta: { page: 1, limit: 20, total: 1, hasMore: false } });
    forum.listCategories.mockResolvedValue({ data: [{ id: 3, categoryName: 'General' }] });
    forum.updateThread.mockResolvedValue({ data: { ...row, title: 'Updated title' } });
    forum.moderateThread.mockResolvedValue({ data: { ...row, isPinned: true } });
    useAuth.mockReturnValue({ user: { id: 1, roles: ['user', 'moderator'], role: 'user', accountStatus: 'active' } });
  });

  afterEach(() => clearAsyncSectionCache());

  const renderPage = (path = '/forum/threads') => render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ForumThreadsPage />
    </MemoryRouter>,
  );

  const findThreadCard = () => screen.getAllByRole('article').find((node) => within(node).queryByText('Original title') !== null);

  it('resolves creatorId=self to the signed-in user', async () => {
    renderPage('/forum/threads?creatorId=self');
    await screen.findByText('Original title');
    expect(forum.listThreads).toHaveBeenCalledWith(expect.objectContaining({ creatorId: '1' }), expect.anything());
    expect(screen.getByRole('link', { name: 'social.myThreads' })).toBeTruthy();
  });

  it('uses the envelope returned by a dialog edit', async () => {
    renderPage();
    await screen.findByText('Original title');

    const article = findThreadCard();
    expect(article).toBeTruthy();
    expect(screen.getByText('report:forum_thread:4').getAttribute('href'))
      .toBe('/reports?targetType=forum_thread&targetId=4&reportedUserId=99');
    fireEvent.click(within(article).getByRole('button', { name: 'common.edit' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('forum.titleField'), { target: { value: 'Updated title' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'common.save' }));

    expect(await screen.findByText('Updated title')).toBeTruthy();
    expect(forum.updateThread).toHaveBeenCalledWith(4, { categoryId: 3, title: 'Updated title', threadBody: '<p>Body</p>' });
  });

  it('confirms moderation actions in a dialog before calling the API', async () => {
    renderPage();
    await screen.findByText('Original title');

    const article = findThreadCard();
    fireEvent.click(within(article).getByRole('button', { name: 'forum.pin' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'forum.pin' }));

    expect(await screen.findByText('forum.unpin')).toBeTruthy();
    expect(forum.moderateThread).toHaveBeenCalledWith(4, { isPinned: true });
  });

  it('gives the category section its own error with retry', async () => {
    forum.listCategories.mockRejectedValueOnce(new Error('categories failed'));
    renderPage();
    expect(await screen.findByText('Original title')).toBeTruthy();
    expect(await screen.findByText('categories failed')).toBeTruthy();

    forum.listCategories.mockResolvedValueOnce({ data: [{ id: 3, categoryName: 'General' }] });
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(await screen.findByRole('link', { name: 'General' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('categories failed')).toBeNull());
  });

  it('shows a thread load error with retry and an empty state', async () => {
    forum.listThreads.mockRejectedValueOnce(new Error('threads failed'));
    renderPage();
    expect(await screen.findByText('threads failed')).toBeTruthy();

    forum.listThreads.mockResolvedValueOnce({ data: [], meta: { page: 1, limit: 20, total: 0, hasMore: false } });
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(await screen.findByText('forum.emptyThreads')).toBeTruthy();
  });

  it('keeps the active sort when navigating categories from the sidebar', async () => {
    renderPage('/forum/threads?sort=top');
    await screen.findByText('Original title');
    expect(forum.listThreads).toHaveBeenCalledWith(expect.objectContaining({ sort: 'top' }), expect.anything());

    fireEvent.click(screen.getByRole('link', { name: 'General' }));
    await waitFor(() => expect(forum.listThreads).toHaveBeenLastCalledWith(
      expect.objectContaining({ category_id: '3', sort: 'top' }),
      expect.anything(),
    ));
  });

  it('applies a sidebar sort through the list API', async () => {
    renderPage();
    await screen.findByText('Original title');
    fireEvent.click(screen.getByRole('link', { name: 'forum.sortOptions.hot' }));

    await waitFor(() => expect(forum.listThreads).toHaveBeenLastCalledWith(
      expect.objectContaining({ sort: 'hot' }),
      expect.anything(),
    ));
  });

  it('applies typed search text while preserving category and sort', async () => {
    renderPage('/forum/threads?category_id=3&sort=top');
    await screen.findByText('Original title');
    expect(screen.getByLabelText('forum.search').getAttribute('placeholder')).toBe('forum.search');

    fireEvent.change(screen.getByLabelText('forum.search'), { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'common.apply' }));

    await waitFor(() => expect(forum.listThreads).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: 'hello', category_id: '3', sort: 'top' }),
      expect.anything(),
    ));
  });

  it('clears search with the inline reset while preserving category and sort', async () => {
    renderPage('/forum/threads?category_id=3&sort=top&q=hello');
    await screen.findByText('Original title');
    expect(screen.getByLabelText('forum.search').value).toBe('hello');

    fireEvent.click(screen.getByRole('button', { name: 'common.reset' }));

    await waitFor(() => expect(forum.listThreads).toHaveBeenLastCalledWith(
      expect.objectContaining({ category_id: '3', sort: 'top' }),
      expect.anything(),
    ));
    const lastParams = forum.listThreads.mock.calls[forum.listThreads.mock.calls.length - 1][0];
    expect(lastParams).not.toHaveProperty('q');
    expect(screen.getByLabelText('forum.search').value).toBe('');
  });
});

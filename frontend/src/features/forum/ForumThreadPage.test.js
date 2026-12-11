import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ForumThreadPage from './ForumThreadPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err.message,
  fieldErrors: () => ({}),
}));
jest.mock('../../api/modules', () => ({
  forum: {
    getThread: jest.fn(),
    listCategories: jest.fn(),
    updateThread: jest.fn(),
    removeThread: jest.fn(),
    moderateThread: jest.fn(),
    listReplies: jest.fn(),
    createReply: jest.fn(),
    removeReply: jest.fn(),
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

describe('ForumThreadPage envelope handling', () => {
  const thread = {
    id: 7,
    categoryId: 3,
    creatorId: 99,
    title: 'Thread title',
    threadBody: '<p>Thread body</p>',
    moderationStatus: 'visible',
    isPinned: false,
    isLocked: false,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    forum.getThread.mockResolvedValue({ data: thread });
    forum.listCategories.mockResolvedValue({ data: [{ id: 3, categoryName: 'General' }] });
    forum.updateThread.mockResolvedValue({ data: { ...thread, title: 'Updated title' } });
    forum.moderateThread.mockResolvedValue({ data: { ...thread, isPinned: true } });
    forum.listReplies.mockResolvedValue({ data: [], meta: { page: 1, limit: 20, total: 0, hasMore: false } });
    forum.createReply.mockResolvedValue({ data: { id: 20, body: 'Created reply' } });
    forum.removeReply.mockResolvedValue({ data: { deleted: true } });
    useAuth.mockReturnValue({ user: { id: 1, roles: ['user', 'moderator'], role: 'user', accountStatus: 'active' } });
  });

  afterEach(() => clearAsyncSectionCache());

  const renderPage = () => render(
    <MemoryRouter initialEntries={['/forum/threads/7']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/forum/threads/:id" element={<ForumThreadPage />} />
      </Routes>
    </MemoryRouter>,
  );

  it('renders an enveloped thread with scoped modal actions', async () => {
    renderPage();
    expect(await screen.findByText('Thread title')).toBeTruthy();
    expect(forum.getThread).toHaveBeenCalledWith('7', expect.objectContaining({ signal: expect.anything() }));
    expect(screen.getByText('Thread body')).toBeTruthy();
    expect(screen.getByText('report:forum_thread:7').getAttribute('href'))
      .toBe('/reports?targetType=forum_thread&targetId=7&reportedUserId=99');

    fireEvent.click(screen.getByText('forum.pin'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'forum.pin' }));

    expect(await screen.findByText('forum.unpin')).toBeTruthy();
    expect(forum.moderateThread).toHaveBeenCalledWith('7', { isPinned: true });
  });

  it('uses the envelope returned by a dialog edit', async () => {
    renderPage();
    expect(await screen.findByText('Thread title')).toBeTruthy();

    fireEvent.click(screen.getByText('forum.editThread'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('forum.titleField'), { target: { value: 'Updated title' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'common.save' }));

    expect(await screen.findByText('Updated title')).toBeTruthy();
    expect(forum.updateThread).toHaveBeenCalledWith('7', { categoryId: 3, title: 'Updated title', threadBody: '<p>Thread body</p>' });
  });

  it('gives the category section its own error with retry', async () => {
    forum.listCategories.mockRejectedValueOnce(new Error('categories failed'));
    renderPage();
    expect(await screen.findByText('Thread title')).toBeTruthy();
    expect(await screen.findByText('categories failed')).toBeTruthy();

    forum.listCategories.mockResolvedValueOnce({ data: [{ id: 3, categoryName: 'General' }] });
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    await waitFor(() => expect(screen.queryByText('categories failed')).toBeNull());
  });

  it('shows a thread load error with retry and an empty state', async () => {
    forum.getThread.mockRejectedValueOnce(new Error('thread failed'));
    renderPage();
    expect(await screen.findByText('thread failed')).toBeTruthy();

    forum.getThread.mockResolvedValueOnce(null);
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(await screen.findByText('common.empty')).toBeTruthy();
  });

  it('groups nested replies and sends parentId when replying to a root', async () => {
    forum.listReplies.mockResolvedValue({
      data: [
        { id: 11, userId: 100, body: 'Root reply', createdAt: '2026-11-23T10:00:00.000Z', author: { id: 100, username: 'root' } },
        { id: 12, userId: 101, parentId: 11, body: 'Nested reply', createdAt: '2026-11-23T10:05:00.000Z', author: { id: 101, username: 'child' } },
      ],
      meta: { page: 1, limit: 20, total: 2, hasMore: false },
    });
    renderPage();
    expect(await screen.findByText('Root reply')).toBeTruthy();
    expect(screen.getByText('Nested reply').closest('article').className).toContain('nested');

    fireEvent.click(screen.getByRole('button', { name: 'forum.replyTo' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('forum.body'), { target: { value: 'Nested via UI' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'social.reply' }));
    await waitFor(() => expect(forum.createReply).toHaveBeenCalledWith('7', { body: 'Nested via UI', parentId: 11 }));
  });

  it('disables replies when the thread is locked', async () => {
    forum.getThread.mockResolvedValue({ data: { ...thread, isLocked: true } });
    renderPage();
    expect(await screen.findByText('forum.lockedNotice')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'social.reply' }).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'forum.replyTo' })).toBeNull();
  });
});

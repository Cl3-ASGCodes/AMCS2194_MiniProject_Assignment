import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ForumThreadsPage from './ForumThreadsPage';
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
    listThreads: jest.fn(),
    listCategories: jest.fn(),
    getThread: jest.fn(),
    listReplies: jest.fn(),
    createReply: jest.fn(),
    removeReply: jest.fn(),
  },
}));
jest.mock('../../auth/AuthContext', () => ({
  hasRole: (user, role) => (user?.roles || []).includes(role),
  useAuth: jest.fn(),
}));
jest.mock('../moderation/ReportLink', () => ({ targetType, targetId }) => (
  <a href={`/reports?targetType=${targetType}&targetId=${targetId}`}>report</a>
));

import { forum } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

const author = { id: 99, username: 'alice', displayName: 'Alice' };
const thread = {
  id: 7,
  categoryId: 3,
  creatorId: 99,
  author,
  title: 'Thread title',
  threadBody: '<p>Thread body</p>',
  moderationStatus: 'visible',
};
const replies = [
  { id: 11, threadId: 7, body: 'Existing reply', author },
  { id: 12, threadId: 7, body: 'Other reply', author: { id: 55, username: 'bob', displayName: 'Bob' } },
];

describe('Forum author links and replies', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    useAuth.mockReturnValue({ user: { id: 99, roles: ['user'], role: 'user', accountStatus: 'active' } });
    forum.listCategories.mockResolvedValue({ data: [{ id: 3, categoryName: 'General' }] });
    forum.listThreads.mockResolvedValue({
      data: [{ ...thread, id: 4 }],
      meta: { page: 1, limit: 20, total: 1, hasMore: false },
    });
    forum.getThread.mockResolvedValue({ data: thread });
    forum.listReplies.mockResolvedValue({ data: replies, meta: { page: 1, limit: 20, total: replies.length } });
    forum.createReply.mockResolvedValue({ data: { id: 13, threadId: 7, body: 'New reply', author } });
    forum.removeReply.mockResolvedValue({ data: { deleted: true } });
  });

  afterEach(() => clearAsyncSectionCache());

  const renderThreads = () => render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ForumThreadsPage />
    </MemoryRouter>,
  );

  const renderThread = () => render(
    <MemoryRouter initialEntries={['/forum/threads/7']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/forum/threads/:id" element={<ForumThreadPage />} />
      </Routes>
    </MemoryRouter>,
  );

  it('renders the thread author as an AuthorLink in the list', async () => {
    renderThreads();
    await screen.findByText('Thread title');

    const link = screen.getByRole('link', { name: 'social.viewProfile: Alice' });
    expect(link.getAttribute('href')).toBe('/u/alice');
  });

  it('renders thread and reply authors as AuthorLinks and loads replies', async () => {
    renderThread();
    await screen.findByText('Existing reply');

    expect(screen.getAllByRole('link', { name: 'social.viewProfile: Alice' })).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'social.viewProfile: Bob' }).getAttribute('href')).toBe('/u/bob');
    expect(forum.listReplies).toHaveBeenCalledWith('7', expect.objectContaining({ page: 1, limit: expect.any(Number) }));
  });

  it('creates a reply from an accessible modal and reports success', async () => {
    renderThread();
    await screen.findByText('Existing reply');

    fireEvent.click(screen.getByRole('button', { name: 'social.reply' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    fireEvent.change(within(dialog).getByLabelText('forum.body'), { target: { value: 'New reply' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'social.reply' }));

    await waitFor(() => expect(forum.createReply).toHaveBeenCalledWith('7', { body: 'New reply' }));
    expect(await screen.findByText('New reply')).toBeTruthy();
    expect(await screen.findByText('social.replyCreated')).toBeTruthy();
  });

  it('deletes only the viewer own reply after confirmation and reports success', async () => {
    renderThread();
    await screen.findByText('Existing reply');

    const articles = screen.getAllByRole('article');
    const ownReply = articles.find((node) => within(node).queryByText('Existing reply'));
    const otherReply = articles.find((node) => within(node).queryByText('Other reply'));
    expect(within(otherReply).queryByRole('button', { name: 'common.delete' })).toBeNull();

    fireEvent.click(within(ownReply).getByRole('button', { name: 'common.delete' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'common.delete' }));

    await waitFor(() => expect(forum.removeReply).toHaveBeenCalledWith('7', 11));
    expect(await screen.findByText('forum.deleted')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Existing reply')).toBeNull());
  });
});

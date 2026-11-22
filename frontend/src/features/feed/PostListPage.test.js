import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PostListPage from './PostListPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err.message,
  fieldErrors: () => ({}),
}));
jest.mock('../../api/modules', () => ({
  posts: { list: jest.fn(), create: jest.fn(), update: jest.fn(), remove: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({
  hasRole: (user, role) => (user?.roles || []).includes(role),
  useAuth: jest.fn(),
}));
jest.mock('../moderation/ReportForm', () => ({ targetType, targetId }) => (
  <button type="button">{`report:${targetType}:${targetId}`}</button>
));

import { posts } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

describe('PostListPage', () => {
  const row = { id: 5, authorId: 99, postContent: 'foreign post', moderationStatus: 'visible' };

  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    posts.list.mockResolvedValue({
      data: [row],
      meta: { page: 1, limit: 20, total: 1, hasMore: false },
    });
    posts.update.mockResolvedValue({ data: { ...row, postContent: 'edited body' } });
  });

  afterEach(() => clearAsyncSectionCache());

  const renderPage = () => render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <PostListPage />
    </MemoryRouter>,
  );

  it('uses effective moderator role for management and shows report action', async () => {
    useAuth.mockReturnValue({ user: { id: 1, roles: ['moderator'], role: 'user', accountStatus: 'active' } });
    renderPage();
    await screen.findByText('foreign post');

    expect(screen.getByRole('button', { name: 'posts.edit' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'report:feed_post:5' })).toBeTruthy();
  });

  it('uses the envelope returned by an inline edit', async () => {
    useAuth.mockReturnValue({ user: { id: 99, roles: ['user'], role: 'user', accountStatus: 'active' } });
    renderPage();
    await screen.findByText('foreign post');

    fireEvent.click(screen.getByRole('button', { name: 'posts.edit' }));
    const editFields = await screen.findAllByLabelText('posts.postContent');
    fireEvent.change(editFields[editFields.length - 1], { target: { value: 'edited body' } });
    fireEvent.click(screen.getByRole('button', { name: 'common.save' }));

    expect(await screen.findByText('edited body')).toBeTruthy();
    expect(posts.update).toHaveBeenCalledWith(5, { postContent: 'edited body', mediaUrl: null });
  });

  it('hides management from ordinary users but keeps reporting', async () => {
    useAuth.mockReturnValue({ user: { id: 1, roles: ['user'], role: 'user', accountStatus: 'active' } });
    renderPage();
    await screen.findByText('foreign post');

    expect(screen.queryByRole('button', { name: 'posts.edit' })).toBeNull();
    expect(screen.getByRole('button', { name: 'report:feed_post:5' })).toBeTruthy();
  });

  it('shows a load error with retry and an empty state', async () => {
    useAuth.mockReturnValue({ user: { id: 1, roles: ['user'], role: 'user', accountStatus: 'active' } });
    posts.list.mockRejectedValueOnce(new Error('list failed'));
    const errorView = renderPage();
    expect(await screen.findByText('list failed')).toBeTruthy();

    posts.list.mockResolvedValueOnce({ data: [], meta: { page: 1, limit: 20, total: 0, hasMore: false } });
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(await screen.findByText('posts.empty')).toBeTruthy();
    errorView.unmount();

    clearAsyncSectionCache();
    posts.list.mockResolvedValue({ data: [], meta: { page: 1, limit: 20, total: 0, hasMore: false } });
    const emptyView = renderPage();
    expect(await screen.findByText('posts.empty')).toBeTruthy();
    emptyView.unmount();
  });
});

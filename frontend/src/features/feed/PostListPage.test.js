import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PostListPage from './PostListPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err.message,
  fieldErrors: () => ({}),
}));
jest.mock('../../api/modules', () => ({
  posts: { list: jest.fn(), create: jest.fn(), update: jest.fn(), remove: jest.fn() },
  engagement: {
    like: jest.fn(), unlike: jest.fn(), comments: jest.fn(),
    createComment: jest.fn(), removeComment: jest.fn(), share: jest.fn(),
  },
}));
jest.mock('../../auth/AuthContext', () => ({
  hasRole: (user, role) => (user?.roles || []).includes(role),
  useAuth: jest.fn(),
}));
jest.mock('../moderation/ReportLink', () => ({ targetType, targetId, reportedUserId }) => (
  <a href={`/reports?targetType=${targetType}&targetId=${targetId}&reportedUserId=${reportedUserId}`}>{`report:${targetType}:${targetId}`}</a>
));

import { engagement, posts } from '../../api/modules';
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
    posts.create.mockResolvedValue({ data: { id: 6 } });
    posts.update.mockResolvedValue({ data: { ...row, postContent: 'edited body' } });
    engagement.like.mockResolvedValue({ data: { liked: true, likeCount: 1 } });
    engagement.unlike.mockResolvedValue({ data: { liked: false, likeCount: 0 } });
    engagement.share.mockResolvedValue({ data: { shareCount: 1 } });
    engagement.comments.mockResolvedValue({ data: { data: [], meta: {} } });
    engagement.createComment.mockResolvedValue({ data: { id: 55, body: 'row comment', author: { id: 1 } } });
    useAuth.mockReturnValue({ user: { id: 1, username: 'mod1', roles: ['moderator'], role: 'user', accountStatus: 'active' } });
  });

  afterEach(() => clearAsyncSectionCache());

  const renderPage = (path = '/posts') => render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <PostListPage />
    </MemoryRouter>,
  );

  const openComposer = () => fireEvent.click(screen.getByRole('button', { name: 'posts.composerTitle' }));

  it('uses effective moderator role for management and shows report action', async () => {
    renderPage();
    await screen.findByText('foreign post');

    expect(screen.getByRole('button', { name: 'posts.edit' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'report:feed_post:5' })).toBeTruthy();
  });

  it('resolves author=self to the signed-in user tag', async () => {
    renderPage('/posts?author=self');
    await screen.findByText('foreign post');
    expect(posts.list).toHaveBeenCalledWith(expect.objectContaining({ author: 'mod1' }), expect.anything());
    expect(screen.getByRole('link', { name: 'social.myPosts' })).toBeTruthy();
  });

  it('adds a created post to the top of the list', async () => {
    posts.create.mockResolvedValueOnce({ data: { id: 6, authorId: 1, postContent: 'New row', moderationStatus: 'visible' } });
    const { container } = renderPage();
    await screen.findByText('foreign post');

    openComposer();
    fireEvent.change(screen.getByLabelText('posts.postContent'), { target: { value: 'New row' } });
    fireEvent.click(screen.getByRole('button', { name: 'posts.create' }));

    await waitFor(() => expect(screen.queryByLabelText('posts.postContent')).toBeNull());
    expect(await screen.findByText('New row')).toBeTruthy();
    const contents = Array.from(container.querySelectorAll('.post-content')).map((node) => node.textContent);
    expect(contents[0]).toContain('New row');
    expect(contents[1]).toContain('foreign post');
    expect(posts.create).toHaveBeenCalledWith(expect.objectContaining({ postContent: 'New row' }));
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
    // Unchanged mediaUrl (serializer signed URL) is omitted from the payload.
    expect(posts.update).toHaveBeenCalledWith(5, { postContent: 'edited body' });
  });

  it('hides management from ordinary users but keeps reporting', async () => {
    useAuth.mockReturnValue({ user: { id: 1, roles: ['user'], role: 'user', accountStatus: 'active' } });
    renderPage();
    await screen.findByText('foreign post');

    expect(screen.queryByRole('button', { name: 'posts.edit' })).toBeNull();
    expect(screen.getByRole('link', { name: 'report:feed_post:5' })).toBeTruthy();
  });

  it('shows a load error with retry and an empty state', async () => {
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

  it('sends requiredTierId as a number from the advanced composer fields', async () => {
    renderPage();
    await screen.findByText('foreign post');

    openComposer();
    fireEvent.change(screen.getByLabelText('posts.postContent'), { target: { value: 'new post' } });
    fireEvent.change(screen.getByLabelText('Required tier ID'), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'posts.create' }));

    await waitFor(() => expect(posts.create).toHaveBeenCalledWith(expect.objectContaining({
      postContent: 'new post', requiredTierId: 7,
    })));
  });

  it('exposes engagement controls and a comment modal on each row', async () => {
    useAuth.mockReturnValue({ user: { id: 1, roles: ['user'], role: 'user', accountStatus: 'active' } });
    renderPage();
    await screen.findByText('foreign post');

    fireEvent.click(screen.getByRole('button', { name: /social.like/ }));
    await waitFor(() => expect(engagement.like).toHaveBeenCalledWith({
      targetType: 'feed_post', targetId: 5,
    }));
    await screen.findByRole('button', { name: /social.liked/ });

    fireEvent.click(screen.getByRole('button', { name: /social.repost/ }));
    const shareDialog = await screen.findByRole('dialog');
    const shareButtons = within(shareDialog).getAllByRole('button', { name: 'social.repost' });
    fireEvent.click(shareButtons[shareButtons.length - 1]);
    await waitFor(() => expect(engagement.share).toHaveBeenCalledWith(5, {}));

    fireEvent.click(screen.getByRole('button', { name: /social.comment/ }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(engagement.comments).toHaveBeenCalledWith(
      expect.objectContaining({ targetType: 'feed_post', targetId: 5 }),
      expect.anything(),
    );
  });

  it('does not trigger engagement APIs for anonymous visitors', async () => {
    useAuth.mockReturnValue({ user: null });
    renderPage();
    await screen.findByText('foreign post');

    expect(screen.getByText('social.signInToEngage')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'posts.create' })).toBeNull();
    const likeButton = screen.getByRole('button', { name: /social.like/ });
    expect(likeButton.disabled).toBe(true);
    fireEvent.click(likeButton);
    expect(engagement.like).not.toHaveBeenCalled();
    expect(engagement.comments).not.toHaveBeenCalled();
  });
});

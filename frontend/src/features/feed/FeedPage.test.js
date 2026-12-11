import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
  posts: { create: jest.fn() },
  engagement: {
    like: jest.fn(), unlike: jest.fn(), comments: jest.fn(),
    createComment: jest.fn(), removeComment: jest.fn(), share: jest.fn(),
  },
}));
jest.mock('../../auth/AuthContext', () => ({
  useAuth: jest.fn(),
}));
jest.mock('../moderation/ReportLink', () => ({ targetType, targetId, reportedUserId }) => (
  <a href={`/reports?targetType=${targetType}&targetId=${targetId}&reportedUserId=${reportedUserId}`}>{`report:${targetType}:${targetId}`}</a>
));

import { engagement, feed, posts } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

describe('FeedPage', () => {
  const meta = { page: 1, limit: 20, total: 3, hasMore: false };

  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    useAuth.mockReturnValue({ user: { id: 1, accountStatus: 'active' } });
    engagement.like.mockResolvedValue({ data: { liked: true, likeCount: 3 } });
    engagement.unlike.mockResolvedValue({ data: { liked: false, likeCount: 2 } });
    engagement.share.mockResolvedValue({ data: { shareCount: 1 } });
    engagement.comments.mockResolvedValue({ data: { data: [], meta: {} } });
    engagement.createComment.mockResolvedValue({ data: { id: 101, body: 'hello', author: { id: 1 } } });
    posts.create.mockResolvedValue({ data: { id: 9, postContent: 'Created post' } });
  });

  afterEach(() => clearAsyncSectionCache());

  const renderPage = () => render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <FeedPage />
    </MemoryRouter>,
  );

  const openComposer = () => fireEvent.click(screen.getByRole('button', { name: 'posts.composerTitle' }));

  const postItem = () => ({
    data: [{
      type: 'post',
      post: {
        id: 1, authorId: 2, postContent: 'Feed post', likeCount: 2, commentCount: 0, shareCount: 0,
      },
    }],
    meta,
  });

  it('switches sort tabs and resets pagination', async () => {
    feed.list.mockImplementation((params) => Promise.resolve({
      data: [{ type: 'post', post: { id: 1, authorId: 2, postContent: 'Feed post' } }],
      meta: { page: params.page, limit: params.limit, total: 40, hasMore: params.page < 2 },
    }));
    renderPage();
    expect(await screen.findByText('Feed post')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'common.showMore' }));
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

  it('adds a created post to the top of the feed stack', async () => {
    feed.list.mockResolvedValue(postItem());
    posts.create.mockResolvedValueOnce({ data: { id: 9, authorId: 1, postContent: 'Brand new post' } });
    const { container } = renderPage();
    expect(await screen.findByText('Feed post')).toBeTruthy();

    openComposer();
    fireEvent.change(screen.getByLabelText('posts.postContent'), { target: { value: 'Brand new post' } });
    fireEvent.click(screen.getByRole('button', { name: 'posts.create' }));

    await waitFor(() => expect(screen.queryByLabelText('posts.postContent')).toBeNull());
    expect(await screen.findByText('Brand new post')).toBeTruthy();
    const contents = Array.from(container.querySelectorAll('.post-content')).map((node) => node.textContent);
    expect(contents[0]).toContain('Brand new post');
    expect(contents[1]).toContain('Feed post');
    expect(posts.create).toHaveBeenCalledWith(expect.objectContaining({ postContent: 'Brand new post' }));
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
    expect(screen.getByRole('button', { name: 'common.showMore' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'report:feed_post:11' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'report:feed_post:12' })).toBeNull();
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

  it('adds a Following tab for signed-in users', async () => {
    feed.list.mockResolvedValue({ data: [], meta });
    renderPage();
    expect(await screen.findByText('feed.empty')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'social.following' }));
    await waitFor(() => expect(feed.list).toHaveBeenCalledWith(
      expect.objectContaining({ following: 1, page: 1 }),
      expect.objectContaining({ signal: expect.anything() }),
    ));
  });

  it('hides the Following tab and prompts anonymous users without calling engagement APIs', async () => {
    useAuth.mockReturnValue({ user: null });
    feed.list.mockResolvedValue(postItem());
    renderPage();
    expect(await screen.findByText('Feed post')).toBeTruthy();

    expect(screen.queryByRole('tab', { name: 'social.following' })).toBeNull();
    expect(screen.getByText('social.signInToEngage')).toBeTruthy();
    const likeButton = screen.getByRole('button', { name: /social.like/ });
    expect(likeButton.disabled).toBe(true);
    fireEvent.click(likeButton);
    expect(engagement.like).not.toHaveBeenCalled();
    expect(engagement.comments).not.toHaveBeenCalled();
  });

  it('gates engagement for unverified accounts', async () => {
    useAuth.mockReturnValue({ user: { id: 1, accountStatus: 'pending' } });
    feed.list.mockResolvedValue(postItem());
    renderPage();
    await screen.findByText('Feed post');

    expect(screen.getByText('social.verifiedToEngage')).toBeTruthy();
    expect(screen.getByRole('button', { name: /social.comment/ }).disabled).toBe(true);
  });

  it('likes, shares, and opens the comment modal from a feed post', async () => {
    feed.list.mockResolvedValue(postItem());
    renderPage();
    expect(await screen.findByText('Feed post')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /social.like/ }));
    await waitFor(() => expect(engagement.like).toHaveBeenCalledWith({
      targetType: 'feed_post', targetId: 1,
    }));
    expect(await screen.findByRole('button', { name: /social.liked/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /social.repost/ }));
    const shareDialog = await screen.findByRole('dialog');
    const shareButtons = within(shareDialog).getAllByRole('button', { name: 'social.repost' });
    fireEvent.click(shareButtons[shareButtons.length - 1]);
    await waitFor(() => expect(engagement.share).toHaveBeenCalledWith(1, {}));

    fireEvent.click(screen.getByRole('button', { name: /social.comment/ }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(engagement.comments).toHaveBeenCalledWith(
      expect.objectContaining({ targetType: 'feed_post', targetId: 1 }),
      expect.anything(),
    );

    fireEvent.change(screen.getByLabelText('social.addComment'), { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'social.comment' }));
    await waitFor(() => expect(engagement.createComment).toHaveBeenCalledWith(
      expect.objectContaining({ targetType: 'feed_post', targetId: 1, body: 'hello' }),
    ));
    expect(await screen.findByText('hello')).toBeTruthy();
  });
});

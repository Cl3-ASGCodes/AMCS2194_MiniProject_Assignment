import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PostDetailPage from './PostDetailPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorCode: (err) => err?.response?.data?.error?.code,
  errorMessage: (err) => err.message,
  fieldErrors: () => ({}),
}));
jest.mock('../../api/modules', () => ({
  posts: { get: jest.fn(), list: jest.fn(), update: jest.fn(), remove: jest.fn() },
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

describe('PostDetailPage envelope handling', () => {
  const post = { id: 5, authorId: 99, author: { id: 99, username: 'bob99', displayName: 'Bob' }, postContent: 'detail body', mediaUrl: '', moderationStatus: 'visible' };
  const lockedError = (details) => ({
    message: 'This post requires a subscription',
    response: { data: { error: { code: 'CONTENT_LOCKED', message: 'This post requires a subscription', details } } },
  });

  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    posts.get.mockResolvedValue({ data: post });
    posts.list.mockResolvedValue({ rows: [post] });
    posts.update.mockResolvedValue({
      data: { id: 5, authorId: 99, postContent: 'edited body', mediaUrl: '', moderationStatus: 'visible' },
    });
    engagement.like.mockResolvedValue({ data: { liked: true, likeCount: 1 } });
    engagement.unlike.mockResolvedValue({ data: { liked: false, likeCount: 0 } });
    engagement.share.mockResolvedValue({ data: { shareCount: 1 } });
    engagement.comments.mockResolvedValue({ data: { data: [], meta: {} } });
    engagement.createComment.mockResolvedValue({ data: { id: 77, body: 'detail comment', author: { id: 1 } } });
    useAuth.mockReturnValue({ user: { id: 1, roles: ['user'], role: 'user', accountStatus: 'active' } });
  });

  afterEach(() => clearAsyncSectionCache());

  const renderPage = () => render(
    <MemoryRouter initialEntries={['/posts/5']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/posts/:id" element={<PostDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );

  it('renders an enveloped post and exposes reporting', async () => {
    renderPage();
    expect(await screen.findByText('detail body')).toBeTruthy();
    expect(posts.get).toHaveBeenCalledWith('5', expect.objectContaining({ signal: expect.anything() }));
    expect(screen.getByText('report:feed_post:5')).toBeTruthy();
  });

  it('uses the envelope returned by an inline edit', async () => {
    useAuth.mockReturnValue({ user: { id: 99, roles: ['user'], role: 'user', accountStatus: 'active' } });
    // Serializer signed URL (>500 chars): editing text alone must not resubmit it.
    const signed = `https://bucket.example.com/post/99/a.png?sig=${'x'.repeat(600)}`;
    posts.get.mockResolvedValue({ data: { ...post, mediaUrl: signed } });
    posts.list.mockResolvedValue({ rows: [{ ...post, mediaUrl: signed }] });
    renderPage();
    await screen.findByText('detail body');

    fireEvent.click(screen.getByText('posts.edit'));
    fireEvent.change(await screen.findByLabelText('posts.postContent'), { target: { value: 'edited body' } });
    fireEvent.click(screen.getByRole('button', { name: 'common.save' }));

    expect(await screen.findByText('edited body')).toBeTruthy();
    expect(posts.update).toHaveBeenCalledWith('5', { postContent: 'edited body' });
  });

  it('shows a load error with retry and a not-found state', async () => {
    posts.get.mockRejectedValueOnce(new Error('detail failed'));
    renderPage();
    expect(await screen.findByText('detail failed')).toBeTruthy();

    posts.get.mockResolvedValueOnce(null);
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(await screen.findByText('posts.notFound')).toBeTruthy();
  });

  it('adds engagement controls and links the author from the aside', async () => {
    renderPage();
    expect(await screen.findByText('detail body')).toBeTruthy();

    const authorLinks = screen.getAllByRole('link', { name: /social.viewProfile/ });
    expect(authorLinks.length).toBeGreaterThan(1);
    expect(authorLinks.every((link) => link.getAttribute('href') === '/u/bob99')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /social.like/ }));
    await screen.findByRole('button', { name: /social.liked/ });
    expect(engagement.like).toHaveBeenCalledWith({ targetType: 'feed_post', targetId: 5 });

    fireEvent.click(screen.getByRole('button', { name: /social.comment/ }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(engagement.comments).toHaveBeenCalledWith(
      expect.objectContaining({ targetType: 'feed_post', targetId: 5 }),
      expect.anything(),
    );
  });

  it('prompts anonymous visitors and never calls engagement APIs', async () => {
    useAuth.mockReturnValue({ user: null });
    renderPage();
    expect(await screen.findByText('detail body')).toBeTruthy();

    expect(screen.getByText('social.signInToEngage')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /social.like/ }));
    expect(engagement.like).not.toHaveBeenCalled();
  });

  it('renders a paywall with the tier name from CONTENT_LOCKED details', async () => {
    posts.get.mockRejectedValue(lockedError({
      requiredTierId: 12,
      requiredTierName: 'Gold tier',
      requiredTierPrice: 20,
      reason: 'SUBSCRIPTION_REQUIRED',
      authorId: 99,
    }));
    renderPage();
    expect(await screen.findByText('Gold tier')).toBeTruthy();

    expect(screen.queryByText('This post requires a subscription')).toBeNull();
    expect(screen.getByRole('link', { name: /social.unlock/ }).getAttribute('href')).toBe('/tiers?creator=bob99');
    expect(engagement.comments).not.toHaveBeenCalled();
  });

  it('resolves the locked post author from the list when details omit it', async () => {
    posts.get.mockRejectedValue(lockedError({
      requiredTierId: 12,
      requiredTierName: 'Silver tier',
      requiredTierPrice: 10,
      reason: 'SUBSCRIPTION_REQUIRED',
    }));
    renderPage();
    expect(await screen.findByText('Silver tier')).toBeTruthy();

    expect(posts.list).toHaveBeenCalled();
    expect(screen.getByRole('link', { name: /social.unlock/ }).getAttribute('href')).toBe('/tiers?creator=bob99');
  });
});

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CommentModal from './CommentModal';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err.message,
}));
jest.mock('../../api/modules', () => ({
  engagement: {
    comments: jest.fn(), createComment: jest.fn(), removeComment: jest.fn(),
  },
}));
jest.mock('../../auth/AuthContext', () => ({
  useAuth: jest.fn(),
}));

import { engagement } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';

describe('CommentModal', () => {
  const post = { id: 5, postContent: 'a post' };
  const alice = { id: 2, username: 'alice', displayName: 'Alice' };
  const me = { id: 1, username: 'me', displayName: 'Me' };
  const comments = [
    { id: 1, parentId: null, body: 'top one', userId: 2, author: alice },
    { id: 2, parentId: null, body: 'top two', userId: 3, author: { id: 3, username: 'bob' } },
    { id: 3, parentId: 1, body: 'child reply', userId: 1, author: me },
    { id: 4, parentId: null, body: 'mine', userId: 1, author: me },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    useAuth.mockReturnValue({ user: { id: 1, accountStatus: 'active' } });
    engagement.comments.mockResolvedValue({ data: { data: comments, meta: {} } });
    engagement.createComment.mockResolvedValue({ data: { id: 9, body: 'hello', author: me } });
    engagement.removeComment.mockResolvedValue({ data: { deleted: true } });
  });

  const renderModal = (props = {}) => render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <CommentModal open post={post} canEngage onClose={jest.fn()} {...props} />
    </MemoryRouter>,
  );

  it('loads comments and nests one-level replies under their parent', async () => {
    renderModal();
    expect(await screen.findByText('top one')).toBeTruthy();
    expect(screen.getByText('child reply')).toBeTruthy();
    expect(screen.getByText('top two')).toBeTruthy();
    expect(engagement.comments).toHaveBeenCalledWith(
      expect.objectContaining({ targetType: 'feed_post', targetId: 5, page: 1, limit: 50 }),
      expect.anything(),
    );
    expect(screen.getAllByRole('button', { name: 'social.reply' })).toHaveLength(3);
  });

  it('shows loading, empty, and retryable error states', async () => {
    engagement.comments.mockImplementation(() => new Promise(() => {}));
    const loadingView = renderModal();
    expect(screen.getByRole('status')).toBeTruthy();
    loadingView.unmount();

    jest.clearAllMocks();
    engagement.comments.mockResolvedValueOnce({ data: { data: [], meta: {} } });
    const emptyView = renderModal();
    expect(await screen.findByText('social.noComments')).toBeTruthy();
    emptyView.unmount();

    jest.clearAllMocks();
    engagement.comments.mockRejectedValueOnce(new Error('comments down'));
    const errorView = renderModal();
    expect(await screen.findByText('comments down')).toBeTruthy();
    engagement.comments.mockResolvedValueOnce({ data: { data: comments, meta: {} } });
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(await screen.findByText('top one')).toBeTruthy();
    errorView.unmount();
  });

  it('creates a comment from the composer and reports the new count', async () => {
    const onCreated = jest.fn();
    renderModal({ onCreated });
    await screen.findByText('top one');

    fireEvent.change(screen.getByLabelText('social.addComment'), { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'social.comment' }));

    await waitFor(() => expect(engagement.createComment).toHaveBeenCalledWith({
      targetType: 'feed_post', targetId: 5, body: 'hello',
    }));
    expect(await screen.findByText('hello')).toBeTruthy();
    expect(onCreated).toHaveBeenCalled();
  });

  it('creates a one-level reply with parentId', async () => {
    renderModal();
    await screen.findByText('top one');

    fireEvent.click(screen.getAllByRole('button', { name: 'social.reply' })[0]);
    const replyField = screen.getByLabelText('social.reply');
    fireEvent.change(replyField, { target: { value: 'nested' } });
    fireEvent.click(within(replyField.closest('form')).getByRole('button', { name: 'social.reply' }));

    await waitFor(() => expect(engagement.createComment).toHaveBeenCalledWith({
      targetType: 'feed_post', targetId: 5, body: 'nested', parentId: 1,
    }));
    expect(await screen.findByText('nested')).toBeTruthy();
  });

  it('deletes only the current user comment', async () => {
    const onDeleted = jest.fn();
    renderModal({ onDeleted });
    await screen.findByText('mine');

    expect(screen.getAllByRole('button', { name: 'common.delete' })).toHaveLength(2);
    const deleteButtons = screen.getAllByRole('button', { name: 'common.delete' });
    fireEvent.click(deleteButtons[deleteButtons.length - 1]);

    await waitFor(() => expect(engagement.removeComment).toHaveBeenCalledWith(4));
    await waitFor(() => expect(screen.queryByText('mine')).toBeNull());
    expect(onDeleted).toHaveBeenCalled();
    expect(screen.getByText('top one')).toBeTruthy();
  });

  it('does not fetch comments or render a composer for blocked users', async () => {
    useAuth.mockReturnValue({ user: null });
    renderModal({ canEngage: false });
    expect(screen.getByText('social.signInToEngage')).toBeTruthy();
    expect(screen.queryByLabelText('social.addComment')).toBeNull();
    expect(engagement.comments).not.toHaveBeenCalled();

    useAuth.mockReturnValue({ user: { id: 1, accountStatus: 'pending' } });
    const pendingView = renderModal({ canEngage: false });
    expect(screen.getAllByText('social.verifiedToEngage').length).toBeGreaterThan(0);
    pendingView.unmount();
  });
});

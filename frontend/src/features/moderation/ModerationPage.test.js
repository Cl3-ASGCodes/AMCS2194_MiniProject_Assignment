import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ModerationPage from './ModerationPage';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err?.message || 'error',
}));
jest.mock('../../api/modules', () => ({
  feed: { list: jest.fn() },
  moderation: {
    listReports: jest.fn(),
    updateReport: jest.fn(),
    moderatePost: jest.fn(),
    listModerators: jest.fn(),
  },
}));

import { feed, moderation } from '../../api/modules';

describe('ModerationPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    window.confirm = jest.fn(() => true);
    moderation.listReports.mockResolvedValue({
      data: [{
        id: 11,
        targetType: 'feed_post',
        targetId: 5,
        category: 'other',
        reason: 'Spam content here',
        status: 'open',
        reporterId: 3,
        createdAt: '2026-01-01T00:00:00Z',
      }],
      meta: { page: 1, limit: 20, total: 1, hasMore: false },
    });
    feed.list.mockResolvedValue({
      data: [{ type: 'post', post: { id: 5, postContent: 'Spam post', authorId: 3, moderationStatus: 'visible', isPinned: false, isLocked: false } }],
      meta: {},
    });
    moderation.listModerators.mockResolvedValue({ data: [] });
    moderation.updateReport.mockResolvedValue({ data: { id: 11 } });
    moderation.moderatePost.mockResolvedValue({
      data: { id: 5, postContent: 'Spam post', authorId: 3, moderationStatus: 'hidden', isPinned: false, isLocked: false },
    });
  });

  it('lists reports and resolves them with a resolution note', async () => {
    render(<ModerationPage />);
    await screen.findByText('Spam content here');

    fireEvent.change(screen.getByLabelText('moderation.resolutionNote'), { target: { value: 'Actioned' } });
    fireEvent.click(screen.getByRole('button', { name: 'moderation.resolve' }));

    await waitFor(() => expect(moderation.updateReport).toHaveBeenCalledWith(11, { status: 'resolved', resolutionNote: 'Actioned' }));
    await waitFor(() => expect(moderation.listReports).toHaveBeenCalledTimes(2));
  });

  it('hides a post through the moderation API', async () => {
    render(<ModerationPage />);
    await screen.findByText('Spam post');

    fireEvent.click(screen.getByRole('button', { name: 'moderation.hide' }));

    await waitFor(() => expect(moderation.moderatePost).toHaveBeenCalledWith(5, { moderationStatus: 'hidden' }));
    expect(await screen.findByText('moderation.postUpdated')).toBeTruthy();
  });

  it('renders the moderator section from its own section loader', async () => {
    moderation.listModerators.mockResolvedValue({
      data: [{ id: 3, displayName: 'Mod One', postModerator: true }],
    });
    render(<ModerationPage />);

    expect(await screen.findByText('Mod One')).toBeTruthy();
    expect(moderation.listModerators).toHaveBeenCalledTimes(1);
    expect(moderation.listModerators).toHaveBeenCalledWith(expect.objectContaining({ signal: expect.anything() }));
  });

  it('shows a per-row error when a report action fails', async () => {
    moderation.updateReport.mockRejectedValue(new Error('Update blocked'));
    render(<ModerationPage />);
    await screen.findByText('Spam content here');

    fireEvent.click(screen.getByRole('button', { name: 'moderation.resolve' }));

    expect(await screen.findByText('Update blocked')).toBeTruthy();
  });

  it('shows a section error with a retry action when posts fail to load', async () => {
    feed.list.mockRejectedValue(new Error('Feed down'));
    render(<ModerationPage />);

    expect(await screen.findByText('Feed down')).toBeTruthy();
    expect(await screen.findByText('Spam content here')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'common.retry' })).toBeTruthy();
  });
});

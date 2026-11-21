import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ModerationPage from './ModerationPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: jest.fn((err) => err.message),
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
  });

  it('hides a post through the moderation API', async () => {
    render(<ModerationPage />);
    await screen.findByText('Spam post');

    fireEvent.click(screen.getByRole('button', { name: 'moderation.hide' }));

    await waitFor(() => expect(moderation.moderatePost).toHaveBeenCalledWith(5, { moderationStatus: 'hidden' }));
    expect(await screen.findByText('moderation.postUpdated')).toBeTruthy();
  });
});

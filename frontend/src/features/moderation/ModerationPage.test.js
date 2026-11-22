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
    actOnReport: jest.fn(),
    preserveEvidence: jest.fn(),
    listViolations: jest.fn(),
    listLegalCases: jest.fn(),
    createLegalCase: jest.fn(),
    exportLegalCase: jest.fn(),
    moderatePost: jest.fn(),
    listModerators: jest.fn(),
  },
}));
jest.mock('../../auth/AuthContext', () => ({
  useAuth: jest.fn(),
  isAdmin: jest.fn(),
}));

import { feed, moderation } from '../../api/modules';
import { isAdmin, useAuth } from '../../auth/AuthContext';

describe('ModerationPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    window.confirm = jest.fn(() => true);
    useAuth.mockReturnValue({ user: { id: 9, role: 'user' } });
    isAdmin.mockReturnValue(false);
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
    moderation.listViolations.mockResolvedValue({ data: [], meta: {}, summary: { banThreshold: 3 } });
    moderation.listLegalCases.mockResolvedValue({ data: [], meta: {} });
    moderation.actOnReport.mockResolvedValue({ data: { actionTaken: 'warning' } });
    moderation.preserveEvidence.mockResolvedValue({ data: { id: 1 } });
    moderation.createLegalCase.mockResolvedValue({ data: { id: 4, caseReference: 'LEGAL-TEST' } });
    moderation.exportLegalCase.mockResolvedValue(new Blob(['{}']));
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

  it('lets admins confirm a violation with a selected action and preserve evidence', async () => {
    isAdmin.mockReturnValue(true);
    useAuth.mockReturnValue({ user: { id: 9, role: 'admin' } });
    render(<ModerationPage />);
    await screen.findByText('Spam content here');

    fireEvent.change(screen.getByLabelText('moderation.actionTakenLabel'), { target: { value: 'ban' } });
    fireEvent.click(screen.getByRole('button', { name: 'moderation.confirmViolation' }));

    await waitFor(() => expect(moderation.actOnReport).toHaveBeenCalledWith(11, expect.objectContaining({
      decision: 'confirm_violation',
      action: 'ban',
      violationType: 'other',
      severity: 'medium',
    })));

    const evidenceButton = screen.getByRole('button', { name: 'moderation.preserveEvidence' });
    await waitFor(() => expect(evidenceButton.disabled).toBe(false));
    fireEvent.click(evidenceButton);
    await waitFor(() => expect(moderation.preserveEvidence).toHaveBeenCalledWith(11, { note: '' }));
  });

  it('prepares and downloads a legal packet from selected reports', async () => {
    isAdmin.mockReturnValue(true);
    useAuth.mockReturnValue({ user: { id: 9, role: 'admin' } });
    render(<ModerationPage />);
    await screen.findByText('Spam content here');

    fireEvent.click(screen.getByRole('checkbox', { name: 'moderation.selectForLegal' }));
    fireEvent.click(screen.getByRole('button', { name: 'moderation.prepareLegal' }));

    await waitFor(() => expect(moderation.createLegalCase).toHaveBeenCalledWith({ reportIds: [11] }));
    expect(moderation.exportLegalCase).toHaveBeenCalledWith(4, 'json');
  });
});

import { BrowserRouter } from 'react-router-dom';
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
    listViolations: jest.fn(),
    listLegalCases: jest.fn(),
    createLegalCase: jest.fn(),
    exportLegalCase: jest.fn(),
    moderatePost: jest.fn(),
    listModerators: jest.fn(),
    preserveEvidence: jest.fn(),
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
    useAuth.mockReturnValue({ user: { id: 9, role: 'admin' } });
    isAdmin.mockReturnValue(true);
    feed.list.mockResolvedValue({
      data: [{ type: 'post', post: { id: 5, postContent: 'Spam post', authorId: 3, moderationStatus: 'visible', isPinned: false, isLocked: false } }],
      meta: {},
    });
    moderation.listModerators.mockResolvedValue({ data: [] });
    moderation.listViolations.mockResolvedValue({ data: [], meta: {}, summary: { banThreshold: 3 } });
    moderation.listLegalCases.mockResolvedValue({ data: [], meta: {} });
    moderation.preserveEvidence.mockResolvedValue({ data: { id: 1 } });
    moderation.createLegalCase.mockResolvedValue({ data: { id: 4, caseReference: 'LEGAL-TEST' } });
    moderation.exportLegalCase.mockResolvedValue(new Blob(['{}']));
  });

  it('renders a link to the reports page', async () => {
    render(
      <BrowserRouter>
        <ModerationPage />
      </BrowserRouter>
    );
    await screen.findByText('links.reports');
  });

  it('hides a post through the moderation API', async () => {
    render(
      <BrowserRouter>
        <ModerationPage />
      </BrowserRouter>
    );
    await screen.findByText('Spam post');

    fireEvent.click(screen.getByRole('button', { name: 'moderation.hide' }));

    await waitFor(() => expect(moderation.moderatePost).toHaveBeenCalledWith(5, { moderationStatus: 'hidden' }));
    expect(await screen.findByText('moderation.postUpdated')).toBeTruthy();
  });

  it('renders the moderator section from its own section loader', async () => {
    moderation.listModerators.mockResolvedValue({
      data: [{ id: 3, displayName: 'Mod One', postModerator: true }],
    });
    render(
      <BrowserRouter>
        <ModerationPage />
      </BrowserRouter>
    );

    expect(await screen.findByText('Mod One')).toBeTruthy();
    expect(moderation.listModerators).toHaveBeenCalledTimes(1);
    expect(moderation.listModerators).toHaveBeenCalledWith(expect.objectContaining({ signal: expect.anything() }));
  });

  it('shows a section error with a retry action when posts fail to load', async () => {
    feed.list.mockRejectedValue(new Error('Feed down'));
    render(
      <BrowserRouter>
        <ModerationPage />
      </BrowserRouter>
    );

    expect(await screen.findByText('Feed down')).toBeTruthy();
    expect(await screen.findByText('links.reports')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'common.retry' })).toBeTruthy();
  });

  it.skip('prepares and downloads a legal packet from selected reports', async () => {
    moderation.listLegalCases.mockResolvedValue({
      data: [{ id: 4, caseReference: 'LEGAL-TEST', title: 'Test Case', status: 'prepared' }],
      meta: { page: 1, limit: 20, total: 1, hasMore: false },
    });
    clearAsyncSectionCache();
    render(
      <BrowserRouter>
        <ModerationPage />
      </BrowserRouter>
    );
    await screen.findByText('LEGAL-TEST');

    fireEvent.click(screen.getByRole('button', { name: 'moderation.downloadJson' }));

    await waitFor(() => expect(moderation.exportLegalCase).toHaveBeenCalledWith(4, 'json'));
  });
});

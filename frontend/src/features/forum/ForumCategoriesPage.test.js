import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ForumCategoriesPage from './ForumCategoriesPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorCode: (err) => err?.response?.data?.error?.code,
  errorMessage: (err) => err?.response?.data?.error?.message || err?.message || 'error',
  fieldErrors: () => ({}),
}));
jest.mock('../../api/modules', () => ({
  forum: {
    listCategories: jest.fn(),
    createCategory: jest.fn(),
    updateCategory: jest.fn(),
    leaveCategory: jest.fn(),
    deleteCategory: jest.fn(),
    assignModerator: jest.fn(),
    revokeModerator: jest.fn(),
  },
  moderation: { listModerators: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({
  hasRole: (user, role) => (user?.roles || []).includes(role),
  useAuth: jest.fn(),
}));

import { forum, moderation } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

const category = { id: 1, categoryName: 'Announcements', description: 'News' };

describe('ForumCategoriesPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    useAuth.mockReturnValue({ user: { id: 1, roles: ['admin'] }, reloadUser: jest.fn() });
    forum.listCategories.mockResolvedValue({ data: [category], meta: { page: 1, limit: 20, total: 1, hasMore: false } });
    moderation.listModerators.mockResolvedValue({ data: [] });
    forum.createCategory.mockResolvedValue({ data: { id: 2, categoryName: 'Created', description: '' } });
    forum.updateCategory.mockResolvedValue({
      data: { id: 1, categoryName: 'Updated', description: 'Changed' },
    });
    forum.leaveCategory.mockResolvedValue({ data: { left: true } });
    forum.deleteCategory.mockResolvedValue({ data: { deleted: true } });
  });

  afterEach(() => {
    clearAsyncSectionCache();
    jest.restoreAllMocks();
  });

  const renderPage = () => render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ForumCategoriesPage />
    </MemoryRouter>,
  );

  it('lets an admin create a category from a dialog', async () => {
    renderPage();
    await screen.findByText('Announcements');
    fireEvent.click(screen.getByRole('button', { name: 'forum.createCategory' }));
    fireEvent.change(screen.getByLabelText('forum.categoryName'), { target: { value: 'Created' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'forum.createCategory' }));
    await waitFor(() => expect(forum.createCategory).toHaveBeenCalledWith({ categoryName: 'Created', description: undefined }));
  });

  it('lets an admin edit a category from a dialog and renders the resulting name', async () => {
    renderPage();
    await screen.findByText('Announcements');

    fireEvent.click(screen.getByRole('button', { name: 'forum.editCategory' }));
    fireEvent.change(screen.getByLabelText('forum.categoryName'), { target: { value: 'Updated' } });
    fireEvent.change(screen.getByLabelText('forum.description'), { target: { value: 'Changed' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'common.save' }));

    await waitFor(() => expect(forum.updateCategory).toHaveBeenCalledWith(1, { categoryName: 'Updated', description: 'Changed' }));
    expect(await screen.findByText('Updated')).toBeTruthy();
  });

  it('confirms destructive actions in a dialog instead of window.confirm', async () => {
    renderPage();
    await screen.findByText('Announcements');
    fireEvent.click(screen.getByRole('button', { name: 'forum.deleteForum' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'common.delete' }));
    await waitFor(() => expect(forum.deleteCategory).toHaveBeenCalledWith(1, true));
    expect(window.confirm).not.toHaveBeenCalled();
  });

  it('offers deletion as follow-up when leaving reports FORUM_WITHOUT_OWNER', async () => {
    forum.leaveCategory.mockRejectedValue({
      response: { data: { error: { code: 'FORUM_WITHOUT_OWNER', message: 'No owner' } } },
    });
    renderPage();
    await screen.findByText('Announcements');

    fireEvent.click(screen.getByRole('button', { name: 'forum.leave' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'forum.leave' }));
    expect(await screen.findByRole('button', { name: 'forum.confirmForumDelete' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'forum.confirmForumDelete' }));
    await waitFor(() => expect(forum.deleteCategory).toHaveBeenCalledWith(1, true));
  });

  it('gives the moderator section its own loading and error with retry', async () => {
    moderation.listModerators.mockImplementation(() => new Promise(() => {}));
    const loadingView = renderPage();
    await screen.findByText('Announcements');
    expect(screen.getByText('common.loading')).toBeTruthy();
    loadingView.unmount();

    clearAsyncSectionCache();
    moderation.listModerators.mockRejectedValueOnce(new Error('moderators failed'));
    renderPage();
    expect(await screen.findByText('moderators failed')).toBeTruthy();
    const callsBeforeRetry = moderation.listModerators.mock.calls.length;
    moderation.listModerators.mockResolvedValueOnce({ data: [] });
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    await waitFor(() => expect(moderation.listModerators).toHaveBeenCalledTimes(callsBeforeRetry + 1));
    await waitFor(() => expect(screen.queryByText('moderators failed')).toBeNull());
  });
});

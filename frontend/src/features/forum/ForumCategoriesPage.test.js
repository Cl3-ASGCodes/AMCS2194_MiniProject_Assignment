import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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

const category = { id: 1, categoryName: 'Announcements', description: 'News' };

describe('ForumCategoriesPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    useAuth.mockReturnValue({ user: { id: 1, roles: ['admin'] }, reloadUser: jest.fn() });
    forum.listCategories.mockResolvedValue({ data: [category], meta: { page: 1, limit: 20, total: 1, hasMore: false } });
    moderation.listModerators.mockResolvedValue({ data: [] });
    forum.updateCategory.mockResolvedValue({
      data: { id: 1, categoryName: 'Updated', description: 'Changed' },
    });
    forum.leaveCategory.mockResolvedValue({ data: { left: true } });
    forum.deleteCategory.mockResolvedValue({ data: { deleted: true } });
  });

  afterEach(() => jest.restoreAllMocks());

  const renderPage = () => render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ForumCategoriesPage />
    </MemoryRouter>,
  );

  it('lets an admin edit a category and renders the resulting name', async () => {
    renderPage();
    await screen.findByText('Announcements');

    fireEvent.click(screen.getByRole('button', { name: 'forum.editCategory' }));
    const nameFields = screen.getAllByLabelText('forum.categoryName');
    fireEvent.change(nameFields[nameFields.length - 1], { target: { value: 'Updated' } });
    const descriptionFields = screen.getAllByLabelText('forum.description');
    fireEvent.change(descriptionFields[descriptionFields.length - 1], { target: { value: 'Changed' } });
    fireEvent.click(screen.getByRole('button', { name: 'common.save' }));

    await waitFor(() => expect(forum.updateCategory).toHaveBeenCalledWith(1, { categoryName: 'Updated', description: 'Changed' }));
    expect(await screen.findByText('Updated')).toBeTruthy();
  });

  it('offers deletion as follow-up when leaving reports FORUM_WITHOUT_OWNER', async () => {
    forum.leaveCategory.mockRejectedValue({
      response: { data: { error: { code: 'FORUM_WITHOUT_OWNER', message: 'No owner' } } },
    });
    renderPage();
    await screen.findByText('Announcements');

    fireEvent.click(screen.getByRole('button', { name: 'forum.leave' }));
    expect(await screen.findByRole('button', { name: 'forum.confirmForumDelete' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'forum.confirmForumDelete' }));
    await waitFor(() => expect(forum.deleteCategory).toHaveBeenCalledWith(1, true));
  });
});

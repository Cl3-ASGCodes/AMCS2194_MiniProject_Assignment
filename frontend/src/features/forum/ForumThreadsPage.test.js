import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ForumThreadsPage from './ForumThreadsPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err.message,
  fieldErrors: () => ({}),
}));
jest.mock('../../api/modules', () => ({
  forum: {
    listThreads: jest.fn(),
    listCategories: jest.fn(),
    createThread: jest.fn(),
    updateThread: jest.fn(),
    removeThread: jest.fn(),
    moderateThread: jest.fn(),
  },
}));
jest.mock('../../auth/AuthContext', () => ({
  hasRole: (user, role) => (user?.roles || []).includes(role),
  useAuth: jest.fn(),
}));
jest.mock('../moderation/ReportForm', () => ({ targetType, targetId }) => (
  <button type="button">{`report:${targetType}:${targetId}`}</button>
));

import { forum } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';

describe('ForumThreadsPage envelope handling', () => {
  const row = {
    id: 4,
    categoryId: 3,
    creatorId: 99,
    title: 'Original title',
    threadBody: '<p>Body</p>',
    moderationStatus: 'visible',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    forum.listThreads.mockResolvedValue({ data: [row], meta: { page: 1, limit: 20, total: 1, hasMore: false } });
    forum.listCategories.mockResolvedValue({ data: [{ id: 3, categoryName: 'General' }] });
    forum.updateThread.mockResolvedValue({ data: { ...row, title: 'Updated title' } });
    useAuth.mockReturnValue({ user: { id: 1, roles: ['user', 'moderator'], role: 'user', accountStatus: 'active' } });
  });

  const renderPage = () => render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ForumThreadsPage />
    </MemoryRouter>,
  );

  it('uses the envelope returned by an inline edit', async () => {
    renderPage();
    await screen.findByText('Original title');

    const article = screen.getByRole('article');
    fireEvent.click(within(article).getByText('common.edit'));
    fireEvent.change(within(article).getByLabelText('forum.titleField'), { target: { value: 'Updated title' } });
    fireEvent.click(within(article).getByRole('button', { name: 'common.save' }));

    expect(await screen.findByText('Updated title')).toBeTruthy();
    expect(forum.updateThread).toHaveBeenCalledWith(4, { categoryId: 3, title: 'Updated title', threadBody: '<p>Body</p>' });
  });
});

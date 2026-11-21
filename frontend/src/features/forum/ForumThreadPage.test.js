import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ForumThreadPage from './ForumThreadPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err.message,
  fieldErrors: () => ({}),
}));
jest.mock('../../api/modules', () => ({
  forum: {
    getThread: jest.fn(),
    listCategories: jest.fn(),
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

describe('ForumThreadPage envelope handling', () => {
  const thread = {
    id: 7,
    categoryId: 3,
    creatorId: 99,
    title: 'Thread title',
    threadBody: '<p>Thread body</p>',
    moderationStatus: 'visible',
    isPinned: false,
    isLocked: false,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    forum.getThread.mockResolvedValue({ data: thread });
    forum.listCategories.mockResolvedValue({ data: [{ id: 3, categoryName: 'General' }] });
    forum.moderateThread.mockResolvedValue({ data: { ...thread, isPinned: true } });
    useAuth.mockReturnValue({ user: { id: 1, roles: ['user', 'moderator'], role: 'user', accountStatus: 'active' } });
  });

  const renderPage = () => render(
    <MemoryRouter initialEntries={['/forum/threads/7']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/forum/threads/:id" element={<ForumThreadPage />} />
      </Routes>
    </MemoryRouter>,
  );

  it('renders an enveloped thread with scoped moderation controls', async () => {
    renderPage();
    expect(await screen.findByText('Thread title')).toBeTruthy();
    expect(forum.getThread).toHaveBeenCalledWith('7');
    expect(screen.getByText('Thread body')).toBeTruthy();
    expect(screen.getByText('report:forum_thread:7')).toBeTruthy();

    fireEvent.click(screen.getByText('forum.pin'));
    expect(await screen.findByText('forum.unpin')).toBeTruthy();
    expect(forum.moderateThread).toHaveBeenCalledWith('7', { isPinned: true });
  });
});

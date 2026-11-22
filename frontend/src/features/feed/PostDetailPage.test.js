import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PostDetailPage from './PostDetailPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err.message,
  fieldErrors: () => ({}),
}));
jest.mock('../../api/modules', () => ({
  posts: { get: jest.fn(), update: jest.fn(), remove: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({
  hasRole: (user, role) => (user?.roles || []).includes(role),
  useAuth: jest.fn(),
}));
jest.mock('../moderation/ReportForm', () => ({ targetType, targetId }) => (
  <button type="button">{`report:${targetType}:${targetId}`}</button>
));

import { posts } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

describe('PostDetailPage envelope handling', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    posts.get.mockResolvedValue({
      data: { id: 5, authorId: 99, postContent: 'detail body', mediaUrl: '', moderationStatus: 'visible' },
    });
    posts.update.mockResolvedValue({
      data: { id: 5, authorId: 99, postContent: 'edited body', mediaUrl: '', moderationStatus: 'visible' },
    });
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
    renderPage();
    await screen.findByText('detail body');

    fireEvent.click(screen.getByText('posts.edit'));
    fireEvent.change(await screen.findByLabelText('posts.postContent'), { target: { value: 'edited body' } });
    fireEvent.click(screen.getByRole('button', { name: 'common.save' }));

    expect(await screen.findByText('edited body')).toBeTruthy();
    expect(posts.update).toHaveBeenCalledWith('5', { postContent: 'edited body', mediaUrl: null });
  });

  it('shows a load error with retry and a not-found state', async () => {
    posts.get.mockRejectedValueOnce(new Error('detail failed'));
    renderPage();
    expect(await screen.findByText('detail failed')).toBeTruthy();

    posts.get.mockResolvedValueOnce(null);
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(await screen.findByText('posts.notFound')).toBeTruthy();
  });
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PublicProfilePage from './PublicProfilePage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useParams: jest.fn(),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err?.response?.data?.error?.message || err?.message || 'Something went wrong',
  errorCode: (err) => err?.response?.data?.error?.code,
}));
jest.mock('../../api/modules', () => ({
  users: { getByUsername: jest.fn() },
  posts: { list: jest.fn() },
  tiers: { list: jest.fn() },
  items: { list: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({
  hasRole: (user, role) => (user?.roles || []).includes(role),
  useAuth: jest.fn(),
}));

import { items, posts, tiers, users } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { useParams } from 'react-router-dom';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

describe('PublicProfilePage', () => {
  const profile = { id: 7, username: 'alice', displayName: 'Alice Art', bio: 'Creator bio', roles: ['creator'], accountStatus: 'active' };
  const post = { id: 3, authorId: 7, postContent: 'hello post' };
  const tier = { id: 4, tierName: 'Gold', benefits: 'perks', price: 10, billingCycle: 'monthly', creator_id: 7 };
  const item = { id: 5, itemName: 'Brush', description: 'a brush', price: 0, itemType: 'skin', creatorId: 7 };

  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    useParams.mockReturnValue({ username: 'alice' });
    useAuth.mockReturnValue({ user: { id: 1, roles: ['user'], accountStatus: 'active' } });
    users.getByUsername.mockResolvedValue({ data: profile });
    posts.list.mockResolvedValue({ data: [post], meta: { total: 1 } });
    tiers.list.mockResolvedValue({ data: [tier], meta: { total: 1 } });
    items.list.mockResolvedValue({ data: [item], meta: { total: 1 } });
  });

  const renderPage = () => render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <PublicProfilePage />
    </MemoryRouter>,
  );

  it('loads the profile and all three content sections with section signals', async () => {
    renderPage();
    expect(await screen.findByText('Alice Art')).toBeTruthy();
    expect(screen.getByText('Creator bio')).toBeTruthy();

    await waitFor(() => expect(posts.list).toHaveBeenCalledWith({ authorId: 7, limit: 20 }, expect.objectContaining({ signal: expect.anything() })));
    expect(tiers.list).toHaveBeenCalledWith({ creator_id: 7 }, expect.objectContaining({ signal: expect.anything() }));
    expect(items.list).toHaveBeenCalledWith({ creator_id: 7 }, expect.objectContaining({ signal: expect.anything() }));
    expect(await screen.findByText('hello post')).toBeTruthy();
    expect(users.getByUsername).toHaveBeenCalledWith('alice', expect.objectContaining({ signal: expect.anything() }));

    fireEvent.click(screen.getByRole('tab', { name: 'links.tiers' }));
    expect(await screen.findByText('Gold')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'links.items' }));
    expect(await screen.findByText('Brush')).toBeTruthy();
  });

  it('renders the not-found page for a missing user', async () => {
    users.getByUsername.mockRejectedValueOnce({ response: { status: 404, data: { error: { code: 'NOT_FOUND', message: 'User not found' } } } });
    renderPage();
    expect(await screen.findByText('profile.notFound')).toBeTruthy();
    expect(posts.list).not.toHaveBeenCalled();
  });

  it('shows a real profile error with retry', async () => {
    users.getByUsername.mockRejectedValueOnce(new Error('network down')).mockResolvedValueOnce({ data: profile });
    renderPage();
    expect(await screen.findByText('network down')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(await screen.findByText('Alice Art')).toBeTruthy();
    expect(users.getByUsername.mock.calls.length).toBeGreaterThan(1);
  });

  it('shows a content error with retry instead of an empty tab', async () => {
    posts.list.mockRejectedValueOnce(new Error('posts failed'));
    renderPage();
    expect(await screen.findByText('Alice Art')).toBeTruthy();
    expect(await screen.findByText('posts failed')).toBeTruthy();
    expect(screen.queryByText('posts.empty')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(await screen.findByText('hello post')).toBeTruthy();
  });
});

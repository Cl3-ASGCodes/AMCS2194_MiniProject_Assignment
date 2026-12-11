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
  fieldErrors: (err) => err?.response?.data?.error?.fields || {},
}));
jest.mock('../../api/modules', () => ({
  users: { getByUsername: jest.fn() },
  creators: { access: jest.fn(), posts: jest.fn() },
  posts: { list: jest.fn() },
  tiers: { list: jest.fn() },
  items: { list: jest.fn() },
  subscriptions: { create: jest.fn() },
  purchases: { quote: jest.fn() },
  engagement: { follow: jest.fn(), unfollow: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({
  hasRole: (user, role) => (user?.roles || []).includes(role),
  useAuth: jest.fn(),
}));
jest.mock('../marketplace/TipModal', () => ({ open, creatorId, creatorName }) => (
  open ? <div data-testid="tip-modal">{`${creatorId}:${creatorName}`}</div> : null
));

import { creators, engagement, items, purchases, subscriptions, tiers, users } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { clearQuoteCache } from '../../components/LocalizedMoney';
import { useParams } from 'react-router-dom';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

describe('PublicProfilePage', () => {
  const profile = { id: 7, username: 'alice', displayName: 'Alice Art', bio: 'Creator bio', roles: ['creator'], accountStatus: 'active' };
  const post = { id: 3, authorId: 7, postContent: 'hello post' };
  const lockedPost = { id: 9, authorId: 7, locked: true, teaser: { title: 'Members', excerpt: 'locked' }, access: { requiredTierName: 'Gold' } };
  const tier = { id: 4, tierName: 'Gold', benefits: 'perks', price: 10, billingCycle: 'monthly', creatorId: 7 };
  const item = { id: 5, itemName: 'Brush', description: 'a brush', price: 0, itemType: 'skin', creatorId: 7 };

  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    clearQuoteCache();
    purchases.quote.mockResolvedValue({ data: { amountCharged: 45, currency: 'MYR' } });
    useParams.mockReturnValue({ username: 'alice' });
    useAuth.mockReturnValue({ user: { id: 1, roles: ['user'], accountStatus: 'active' } });
    users.getByUsername.mockResolvedValue({ data: profile });
    creators.access.mockResolvedValue({ data: { creatorId: 7, hasAccess: false, activeTierIds: [], maxTierPrice: 0, following: false, followerCount: 12, tiers: [{ id: 4, tierName: 'Gold', price: 10, hasAccess: false }] } });
    creators.posts.mockResolvedValue({ data: [post, lockedPost], meta: { total: 2 } });
    tiers.list.mockResolvedValue({ data: [tier], meta: { total: 1 } });
    items.list.mockResolvedValue({ data: [item], meta: { total: 1 } });
    subscriptions.create.mockResolvedValue({
      data: {
        subscription: { id: 1, status: 'active' },
        charge: { ref: 'mock_sub_1', amountBaseMYR: 10, platformFeeMYR: 0.6, amountCharged: 10.6, currency: 'MYR', route: 'local-my', status: 'paid' },
      },
    });
    engagement.follow.mockResolvedValue({ data: { ok: true } });
    engagement.unfollow.mockResolvedValue({ data: { ok: true } });
  });

  const renderPage = () => render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <PublicProfilePage />
    </MemoryRouter>,
  );

  it('loads profile, access, creator posts, tiers, items and renders hero/actions', async () => {
    renderPage();
    expect(await screen.findByText('Alice Art')).toBeTruthy();
    expect(screen.getByText('Creator bio')).toBeTruthy();
    expect(await screen.findByText('hello post')).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/social.followerCount/).textContent).toContain('12'));

    await waitFor(() => expect(creators.posts).toHaveBeenCalledWith(7, { limit: 20 }, expect.objectContaining({ signal: expect.anything() })));
    expect(creators.access).toHaveBeenCalledWith(7, expect.objectContaining({ signal: expect.anything() }));
    expect(tiers.list).toHaveBeenCalledWith({ creator_id: 7 }, expect.objectContaining({ signal: expect.anything() }));
    expect(items.list).toHaveBeenCalledWith({ creator_id: 7 }, expect.objectContaining({ signal: expect.anything() }));
    expect(screen.getByRole('link', { name: 'social.viewCreatorFeed' }).getAttribute('href')).toBe('/posts?author=alice');
    expect(screen.getByRole('link', { name: /social.unlockWith/ })).toBeTruthy();
  });

  it('derives the creator cover from existing post imagery', async () => {
    creators.posts.mockResolvedValueOnce({
      data: [{ ...post, mediaUrl: 'https://example.test/creator-cover.jpg' }, lockedPost],
      meta: { total: 2 },
    });
    renderPage();
    await screen.findByText('Alice Art');
    await waitFor(() => expect(document.querySelector('.creator-cover img')?.getAttribute('src')).toBe('https://example.test/creator-cover.jpg'));
  });

  it('supports follow toggle and tip modal', async () => {
    renderPage();
    await screen.findByText('Alice Art');
    fireEvent.click(screen.getByRole('button', { name: 'social.follow' }));
    await waitFor(() => expect(engagement.follow).toHaveBeenCalledWith(7));
    expect(await screen.findByRole('button', { name: 'social.following' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'social.sendTip' }));
    expect(screen.getByTestId('tip-modal').textContent).toContain('alice:Alice Art');
  });

  it('shows real tier access and subscribes with MYR flow', async () => {
    creators.access.mockResolvedValue({ data: { creatorId: 7, hasAccess: true, following: false, followerCount: 1, tiers: [{ id: 4, tierName: 'Gold', price: 10, hasAccess: true }] } });
    renderPage();
    await screen.findByText('Alice Art');
    fireEvent.click(screen.getByRole('tab', { name: 'links.tiers' }));
    expect(await screen.findByText('tiers.hasAccess')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'tiers.subscribe' }));
    expect(screen.getByText('subscriptions.confirmTitle')).toBeTruthy();
    expect(subscriptions.create).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'subscriptions.confirmSubscribe' }));
    await waitFor(() => expect(subscriptions.create).toHaveBeenCalledWith({ tierId: 4, currency: 'MYR' }));
    expect((await screen.findAllByText('subscriptions.subscribed')).length).toBeGreaterThan(0);
    expect(screen.getByText('mock_sub_1')).toBeTruthy();
    expect(screen.getByText('local-my')).toBeTruthy();
  });

  it('quotes public profile tiers from the tier source currency', async () => {
    tiers.list.mockResolvedValueOnce({ data: [{ ...tier, currency: 'USD' }], meta: { total: 1 } });
    renderPage();
    await screen.findByText('Alice Art');
    fireEvent.click(screen.getByRole('tab', { name: 'links.tiers' }));
    await waitFor(() => expect(purchases.quote).toHaveBeenCalledWith({ amount: 10, sourceCurrency: 'USD', currency: 'MYR' }));
  });

  it('renders the not-found page for a missing user', async () => {
    users.getByUsername.mockRejectedValueOnce({ response: { status: 404, data: { error: { code: 'NOT_FOUND', message: 'User not found' } } } });
    renderPage();
    expect(await screen.findByText('profile.notFound')).toBeTruthy();
    expect(creators.posts).not.toHaveBeenCalled();
  });

  it('shows a real profile error with retry', async () => {
    users.getByUsername.mockRejectedValueOnce(new Error('network down')).mockResolvedValueOnce({ data: profile });
    renderPage();
    expect(await screen.findByText('network down')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(await screen.findByText('Alice Art')).toBeTruthy();
  });

  it('shows a posts section error with retry', async () => {
    creators.posts.mockRejectedValueOnce(new Error('posts failed'));
    renderPage();
    expect(await screen.findByText('Alice Art')).toBeTruthy();
    expect(await screen.findByText('posts failed')).toBeTruthy();
    expect(screen.queryByText('posts.empty')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(await screen.findByText('hello post')).toBeTruthy();
  });

  it('renders items with missing item types without crashing', async () => {
    items.list.mockResolvedValueOnce({
      data: [{ id: 6, itemName: 'Unclassified item', description: 'desc', price: 5, creatorId: 7 }],
      meta: { total: 1 },
    });
    renderPage();
    await screen.findByText('Alice Art');
    fireEvent.click(screen.getByRole('tab', { name: 'links.items' }));
    expect(await screen.findByText('Unclassified item')).toBeTruthy();
  });
});

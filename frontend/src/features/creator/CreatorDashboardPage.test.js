import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CreatorDashboardPage from './CreatorDashboardPage';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/modules', () => ({
  creatorDashboard: {
    overview: jest.fn(),
    supporters: jest.fn(),
    income: jest.fn(),
    activity: jest.fn(),
  },
  users: { becomeCreator: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({
  hasRole: (user, role) => (user?.roles || []).includes(role),
  useAuth: jest.fn(),
}));

import { creatorDashboard } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';

const renderPage = () => render(
  <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <CreatorDashboardPage />
  </MemoryRouter>,
);

describe('CreatorDashboardPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    useAuth.mockReturnValue({ user: { id: 9, roles: ['creator'], accountStatus: 'active' }, reloadUser: jest.fn() });
    creatorDashboard.overview.mockResolvedValue({
      range: { from: '2026-11-14T00:00:00.000Z', to: '2026-11-21T00:00:00.000Z' },
      activeSupporters: 14,
      newSupporters: 5,
      cancelledSupporters: 2,
      tierCount: 3,
      itemCount: 7,
      totalTips: 120.5,
      totalItemSales: 300,
      totalSubscriptionRevenue: 45.75,
      followerCount: 88,
      currency: 'BASE',
    });
    creatorDashboard.supporters.mockResolvedValue({
      data: [{
        userId: 11,
        author: { id: 11, username: 'ada', displayName: 'Ada Supporter' },
        tierId: 2,
        tierName: 'Gold',
        price: 12,
        status: 'active',
        startDate: '2026-11-01T00:00:00.000Z',
        endDate: '2026-12-01T00:00:00.000Z',
      }],
      meta: { page: 1, limit: 10, total: 1, hasMore: false },
    });
    creatorDashboard.income.mockResolvedValue({
      range: { from: '2026-11-14T00:00:00.000Z', to: '2026-11-21T00:00:00.000Z' },
      currency: 'BASE',
      totals: {
        grossBaseCurrency: 500.25,
        platformFeeBaseCurrency: 50.25,
        netBaseCurrency: 450,
        byCurrency: [{ currency: 'USD', grossBaseCurrency: 500.25, platformFeeBaseCurrency: 50.25, netBaseCurrency: 450 }],
      },
      timeSeries: [{
        date: '2026-11-20T00:00:00.000Z',
        currency: 'USD',
        grossBaseCurrency: 500.25,
        platformFeeBaseCurrency: 50.25,
        netBaseCurrency: 450,
      }],
      sources: { subscriptions: 1, purchases: 1, tips: 1 },
    });
    creatorDashboard.activity.mockResolvedValue({
      data: [{
        type: 'tip',
        id: 't1',
        actor: { id: 12, username: 'grace', displayName: 'Grace Fan' },
        amount: 10,
        currency: 'USD',
        tierName: null,
        postContent: null,
        createdAt: '2026-11-20T10:00:00.000Z',
      }],
      meta: { page: 1, limit: 10, total: 1, hasMore: false },
    });
  });

  it('renders KPIs and all dashboard sections', async () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'social.creatorDashboard' })).toBeTruthy();
    expect((await screen.findAllByText('social.activeSupporters')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('14').length).toBeGreaterThan(0);
    expect(screen.getAllByText('120.5').length).toBeGreaterThan(0);
    expect(screen.getAllByText('45.75').length).toBeGreaterThan(0);
    expect(screen.getAllByText('88').length).toBeGreaterThan(0);

    expect(await screen.findByText('Ada Supporter')).toBeTruthy();
    expect(screen.getByRole('table', { name: 'social.supporters' })).toBeTruthy();
    expect(screen.getAllByText('500.25').length).toBeGreaterThan(0);
    expect(screen.getByRole('table', { name: 'social.byCurrency' })).toBeTruthy();
    expect(await screen.findByText('Grace Fan')).toBeTruthy();
    expect(screen.getByRole('table', { name: 'social.activity' })).toBeTruthy();
    expect(screen.getAllByRole('region', { name: /^social\./ }).length).toBeGreaterThan(0);
    expect(screen.getAllByText('tip').length).toBeGreaterThan(0);

    expect(creatorDashboard.overview).toHaveBeenCalledWith(expect.objectContaining({ page: 1, limit: 10 }), expect.any(Object));
    expect(creatorDashboard.supporters).toHaveBeenCalledWith(expect.objectContaining({ page: 1, limit: 10 }), expect.any(Object));
    expect(creatorDashboard.income).toHaveBeenCalledTimes(1);
    expect(creatorDashboard.activity).toHaveBeenCalledTimes(1);
  });

  it('supports manual refresh', async () => {
    renderPage();

    await screen.findByText('Grace Fan');
    fireEvent.click(screen.getByRole('button', { name: 'social.refresh' }));
    await waitFor(() => expect(creatorDashboard.overview).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(creatorDashboard.activity).toHaveBeenCalledTimes(2));
  });

  it('shows section errors with a retry action', async () => {
    creatorDashboard.supporters.mockRejectedValue(new Error('Supporters failed'));
    renderPage();

    expect((await screen.findAllByText(/Supporters failed/)).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'common.retry' }).length).toBeGreaterThan(0);
    expect(await screen.findByText('Grace Fan')).toBeTruthy();
  });

  it('shows the become-creator prompt and hides stats for normal users', async () => {
    useAuth.mockReturnValue({ user: { id: 10, roles: ['user'], accountStatus: 'active' }, reloadUser: jest.fn() });
    renderPage();

    expect(await screen.findByRole('button', { name: /becomeCreator/i })).toBeTruthy();
    expect(screen.queryByText('social.activeSupporters')).toBeNull();
    expect(screen.queryByRole('table', { name: 'social.supporters' })).toBeNull();
  });

  it('shows empty states when sections have no rows', async () => {
    creatorDashboard.supporters.mockResolvedValue({ data: [], meta: { page: 1, limit: 10, total: 0, hasMore: false } });
    creatorDashboard.activity.mockResolvedValue({ data: [], meta: { page: 1, limit: 10, total: 0, hasMore: false } });
    renderPage();

    expect(await screen.findByText('social.noSupporters')).toBeTruthy();
    expect(await screen.findByText('social.noActivity')).toBeTruthy();
  });
});

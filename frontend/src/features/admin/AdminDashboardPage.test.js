import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AdminDashboardPage from './AdminDashboardPage';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/modules', () => ({
  admin: {
    dashboardOverview: jest.fn(),
    dashboardAds: jest.fn(),
    dashboardReports: jest.fn(),
    dashboardErrors: jest.fn(),
  },
}));

import { admin } from '../../api/modules';

describe('AdminDashboardPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    admin.dashboardOverview.mockResolvedValue({
      data: {
        range: { from: '2026-11-14T00:00:00.000Z', to: '2026-11-21T00:00:00.000Z' },
        ads: { impressions: 4321, clicks: 321, ctr: 7.43 },
        reports: { total: 12, open: 5, reviewing: 2, suspicious: 4 },
        requests: { total: 9876, errors: 54, errorRate: 0.55, avgResponseMs: 128 },
      },
    });
    admin.dashboardAds.mockResolvedValue({
      data: [{ id: '1', adTitle: 'Sponsor A', impressions: 4321, clicks: 321, ctr: 7.43 }],
      meta: { page: 1, limit: 10, total: 1, hasMore: false },
    });
    admin.dashboardReports.mockResolvedValue({
      data: [{ label: 'inappropriate', total: 9, suspicious: 4 }],
      groupBy: 'day',
    });
    admin.dashboardErrors.mockResolvedValue({
      data: [{ id: '7', createdAt: '2026-11-21T10:00:00.000Z', method: 'GET', path: '/api/v1/items', status: 500, errorCode: 'INTERNAL', message: 'Failure' }],
      meta: { page: 1, limit: 10, total: 1, hasMore: false },
    });
  });

  it('loads all dashboard sections and supports manual refresh', async () => {
    render(<AdminDashboardPage />);

    expect((await screen.findAllByText('4,321')).length).toBeGreaterThan(0);
    await screen.findByText('Sponsor A');
    await screen.findByText('Failure');
    expect(screen.getAllByRole('region', { name: /^dashboard\./ }).length).toBeGreaterThan(0);
    expect(admin.dashboardOverview).toHaveBeenCalledTimes(1);
    expect(admin.dashboardAds).toHaveBeenCalledTimes(1);
    expect(admin.dashboardReports).toHaveBeenCalledTimes(1);
    expect(admin.dashboardErrors).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'dashboard.refresh' }));

    await waitFor(() => expect(admin.dashboardOverview).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(admin.dashboardErrors).toHaveBeenCalledTimes(2));
  });

  it('shows a failed section once in the top alert list with a retry action', async () => {
    admin.dashboardAds.mockRejectedValue(new Error('Ads failed'));
    render(<AdminDashboardPage />);

    const alerts = await screen.findAllByText(/Ads failed/);
    expect(alerts).toHaveLength(1);
    await screen.findByText('Failure');
    expect(admin.dashboardAds).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'common.retry' })).toBeTruthy();
  });
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SubscriptionListPage from './SubscriptionListPage';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }) }));
jest.mock('../../api/client', () => ({ errorMessage: (err) => err.message, fieldErrors: (err) => err?.response?.data?.error?.fields || {} }));
jest.mock('../../api/modules', () => ({ subscriptions: { mine: jest.fn(), cancel: jest.fn() } }));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));

import { subscriptions } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

describe('SubscriptionListPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    useAuth.mockReturnValue({ user: { id: 1, accountStatus: 'active' } });
    subscriptions.mine.mockResolvedValue({ data: [{ id: 9, tierId: 3, status: 'active', startDate: '2026-01-01', endDate: null }], meta: { page: 1, limit: 20, total: 1, hasMore: false } });
    subscriptions.cancel.mockResolvedValue({ data: {} });
  });

  it('shows field errors on cancel and retries load', async () => {
    subscriptions.mine.mockRejectedValueOnce(new Error('load err'));
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><SubscriptionListPage /></MemoryRouter>);
    expect(await screen.findByText('load err')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    await screen.findByText('3');

    subscriptions.cancel.mockRejectedValueOnce({ message: 'bad', response: { data: { error: { fields: { id: 'Cannot cancel' } } } } });
    fireEvent.click(screen.getByRole('button', { name: 'subscriptions.cancel' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'common.confirm' }));
    await waitFor(() => expect(subscriptions.cancel).toHaveBeenCalledWith(9));
    expect(await screen.findByText('Cannot cancel')).toBeTruthy();
  });

  it('filters by status through sidebar links', async () => {
    render(<MemoryRouter initialEntries={['/subscriptions/me?status=active']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><SubscriptionListPage /></MemoryRouter>);
    expect(await screen.findByText('3')).toBeTruthy();
    await waitFor(() => expect(subscriptions.mine).toHaveBeenCalledWith(expect.objectContaining({ status: 'active' }), expect.anything()));
    fireEvent.click(screen.getByRole('link', { name: 'subscriptions.expired' }));
    await waitFor(() => expect(subscriptions.mine).toHaveBeenCalledWith(expect.objectContaining({ status: 'expired' }), expect.anything()));
  });
});

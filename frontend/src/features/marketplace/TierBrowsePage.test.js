import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TierBrowsePage from './TierBrowsePage';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }) }));
jest.mock('../../api/client', () => ({
  errorCode: (err) => err?.response?.data?.error?.code,
  errorMessage: (err) => err.message,
  fieldErrors: (err) => err?.response?.data?.error?.fields || {},
}));
jest.mock('../../api/modules', () => ({
  tiers: { list: jest.fn(), access: jest.fn() },
  subscriptions: { create: jest.fn() },
  purchases: { quote: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('./TipModal', () => ({ open, creatorId, creatorName }) => (
  open ? <div data-testid="tip-modal">{`${creatorId}:${creatorName}`}</div> : null
));
jest.mock('../../hooks/useAsyncSections', () => {
  const actual = jest.requireActual('../../hooks/useAsyncSections');
  return { __esModule: true, ...actual, default: actual.default, clearAsyncSectionCache: actual.clearAsyncSectionCache };
});

import { tiers, subscriptions, purchases } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { clearQuoteCache } from '../../components/LocalizedMoney';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

describe('TierBrowsePage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    clearQuoteCache();
    purchases.quote.mockResolvedValue({ data: { amountCharged: 123, currency: 'JPY', route: 'apac' } });
    useAuth.mockReturnValue({ user: { id: 1, roles: ['user'], accountStatus: 'active' } });
    tiers.list.mockResolvedValue({ data: [{ id: 10, creatorId: 2, tierName: 'Gold', price: 5, billingCycle: 'monthly', benefits: 'Perks', creator: { displayName: 'Creator Two' } }], meta: { page: 1, limit: 20, total: 1, hasMore: false } });
    tiers.access.mockResolvedValue({ data: { hasAccess: false } });
    subscriptions.create.mockResolvedValue({ data: { charge: { ref: 'r1', status: 'paid' } } });
  });

  it('renders the tier manager in manage mode for the signed-in user', async () => {
    render(
      <MemoryRouter initialEntries={['/tiers?creator=self&manage=1']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <TierBrowsePage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('social.myTiers')).toBeTruthy();
    expect(await screen.findByText('Gold')).toBeTruthy();
    expect(tiers.list).toHaveBeenCalledWith(expect.objectContaining({ creator: 'self' }), expect.anything());
  });

  it('loads tiers and retries on error', async () => {
    tiers.list.mockRejectedValueOnce(new Error('boom'));
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><TierBrowsePage /></MemoryRouter>);
    expect(await screen.findByText('boom')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(await screen.findByText('Gold')).toBeTruthy();
  });

  it('subscribes and refreshes access', async () => {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><TierBrowsePage /></MemoryRouter>);
    await screen.findByText('Gold');
    fireEvent.click(screen.getByRole('button', { name: 'tiers.subscribe' }));
    expect(screen.getByText('subscriptions.confirmTitle')).toBeTruthy();
    expect(subscriptions.create).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'subscriptions.confirmSubscribe' }));
    await waitFor(() => expect(subscriptions.create).toHaveBeenCalled());
    expect((await screen.findAllByText('subscriptions.subscribed')).length).toBeGreaterThan(0);
  });

  it('cancels subscribe confirmation without creating a subscription', async () => {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><TierBrowsePage /></MemoryRouter>);
    await screen.findByText('Gold');
    fireEvent.click(screen.getByRole('button', { name: 'tiers.subscribe' }));
    fireEvent.click(screen.getByRole('button', { name: 'common.cancel' }));
    expect(subscriptions.create).not.toHaveBeenCalled();
    expect(screen.queryByText('subscriptions.confirmTitle')).toBeNull();
  });

  it('opens tip modal from tier card', async () => {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><TierBrowsePage /></MemoryRouter>);
    await screen.findByText('Gold');
    fireEvent.click(screen.getByRole('button', { name: 'social.sendTip' }));
    expect(screen.getByTestId('tip-modal').textContent).toContain('2:Creator Two');
  });

  it('quotes tier prices from the tier source currency', async () => {
    tiers.list.mockResolvedValueOnce({ data: [{ id: 10, creatorId: 2, tierName: 'Gold', price: 5, currency: 'USD', billingCycle: 'monthly', benefits: 'Perks' }], meta: { page: 1, limit: 20, total: 1, hasMore: false } });
    const { container } = render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><TierBrowsePage /></MemoryRouter>);
    await screen.findByText('Gold');
    fireEvent.change(screen.getByLabelText('ux.selectedCurrency'), { target: { value: 'JPY' } });
    await waitFor(() => expect(purchases.quote).toHaveBeenCalledWith({ amount: 5, sourceCurrency: 'USD', currency: 'JPY' }));
    expect(container.textContent).toContain('ux.baseAmount USD');
    expect(container.textContent).toContain('ux.selectedCurrency JPY');
  });

  it('applies the compact search input as a q filter', async () => {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><TierBrowsePage /></MemoryRouter>);
    await screen.findByText('Gold');
    fireEvent.change(screen.getByLabelText('tiers.searchPlaceholder'), { target: { value: 'gold' } });
    fireEvent.click(screen.getByRole('button', { name: 'common.apply' }));
    await waitFor(() => expect(tiers.list).toHaveBeenCalledWith(expect.objectContaining({ q: 'gold', sort: 'createdAt', dir: 'desc' }), expect.anything()));
  });

  it('sorts tiers through sidebar links', async () => {
    render(<MemoryRouter initialEntries={['/tiers?q=gold&sort=createdAt&dir=desc']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><TierBrowsePage /></MemoryRouter>);
    await screen.findByText('Gold');
    fireEvent.click(screen.getByRole('link', { name: 'common.sortName' }));
    await waitFor(() => expect(tiers.list).toHaveBeenCalledWith(expect.objectContaining({ q: 'gold', sort: 'tierName', dir: 'asc' }), expect.anything()));
  });
});

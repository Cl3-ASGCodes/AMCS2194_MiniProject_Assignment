import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CheckoutPage from './CheckoutPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err.message,
  fieldErrors: () => ({}),
}));
jest.mock('../../api/modules', () => ({
  items: { list: jest.fn() },
  purchases: { quote: jest.fn(), create: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({
  useAuth: jest.fn(),
}));

import { items, purchases } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

describe('CheckoutPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    items.list.mockResolvedValue({
      data: [{ id: 1, itemName: 'Art', price: 10, itemType: 'commission', creatorId: 2, description: 'desc' }],
      meta: { page: 1, limit: 100, total: 1, hasMore: false },
    });
    purchases.quote.mockResolvedValue({
      data: { amountBaseMYR: 10, platformFeeMYR: 0.6, amountCharged: 45, currency: 'USD', route: 'local-my' },
    });
    purchases.create.mockResolvedValue({ data: { charge: { ref: 'ref1', amountCharged: 10, status: 'paid', currency: 'MYR' }, purchase: { paymentStatus: 'paid' } } });
    useAuth.mockReturnValue({ user: { id: 1, roles: ['user'], role: 'user', accountStatus: 'active' } });
  });

  const renderPage = () => render(
    <MemoryRouter initialEntries={['/checkout/1']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/checkout/:id" element={<CheckoutPage />} />
      </Routes>
    </MemoryRouter>,
  );

  it('shows the converted quote before payment', async () => {
    renderPage();
    await waitFor(() => expect(purchases.quote).toHaveBeenCalled());
    expect(await screen.findByText('checkout.previewLabel')).toBeTruthy();
    expect(screen.getByText(/checkout\.previewFee/)).toBeTruthy();
  });

  it('retries quote and shows payment result', async () => {
    purchases.quote.mockRejectedValueOnce(new Error('quote fail'));
    renderPage();
    expect(await screen.findByText('quote fail')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    await waitFor(() => expect(screen.getByText('checkout.previewLabel')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'checkout.pay' }));
    await waitFor(() => expect(purchases.create).toHaveBeenCalled());
    expect(await screen.findAllByText('checkout.success')).toBeTruthy();
  });
});

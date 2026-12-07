import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PurchaseHistoryPage from './PurchaseHistoryPage';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }) }));
jest.mock('../../api/client', () => ({ errorMessage: (err) => err.message }));
jest.mock('../../api/modules', () => ({ purchases: { mine: jest.fn() } }));

import { purchases } from '../../api/modules';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

describe('PurchaseHistoryPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    purchases.mine.mockResolvedValue({ data: [{ id: 1, itemId: 7, paymentStatus: 'paid', amount: 10, currency: 'MYR', purchasedAt: '2026-01-01', externalGatewayRef: 'ref1' }], meta: { page: 1, limit: 20, total: 1, hasMore: false } });
  });

  it('loads purchases and retries', async () => {
    purchases.mine.mockRejectedValueOnce(new Error('oops'));
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><PurchaseHistoryPage /></MemoryRouter>);
    expect(await screen.findByText('oops')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(await screen.findByText(/purchases.itemId/)).toBeTruthy();
  });
});

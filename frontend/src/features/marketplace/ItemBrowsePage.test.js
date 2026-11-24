import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ItemBrowsePage from './ItemBrowsePage';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }) }));
jest.mock('../../api/client', () => ({ errorMessage: (err) => err.message }));
jest.mock('../../api/modules', () => ({ items: { list: jest.fn() }, purchases: { quote: jest.fn() } }));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));

import { items, purchases } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { clearQuoteCache } from '../../components/LocalizedMoney';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

describe('ItemBrowsePage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    clearQuoteCache();
    purchases.quote.mockResolvedValue({ data: { amountCharged: 45, currency: 'JPY' } });
    useAuth.mockReturnValue({ user: { id: 1, roles: ['user'], accountStatus: 'active' } });
    items.list.mockResolvedValue({ data: [{ id: 5, itemName: 'Skin', itemType: 'skin', price: 10, creatorId: 2, description: 'desc', creator: { id: 2, displayName: 'Creator Two' } }], meta: { page: 1, limit: 20, total: 1, hasMore: false } });
  });

  it('loads items and retries on error', async () => {
    items.list.mockRejectedValueOnce(new Error('load failed'));
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><ItemBrowsePage /></MemoryRouter>);
    expect(await screen.findByText('load failed')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(await screen.findByText('Skin')).toBeTruthy();
  });

  it('shows creator summaries returned with marketplace items', async () => {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><ItemBrowsePage /></MemoryRouter>);
    expect(await screen.findByText('Creator Two')).toBeTruthy();
  });

  it.each([
    ['missing type', undefined],
    ['unknown type', 'digital'],
  ])('renders items with %s without crashing', async (_name, itemType) => {
    items.list.mockResolvedValueOnce({
      data: [{
        id: 6,
        itemName: 'Unclassified',
        description: 'desc',
        price: 0,
        creatorId: 2,
        ...(itemType ? { itemType } : {}),
      }],
      meta: { page: 1, limit: 20, total: 1, hasMore: false },
    });
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><ItemBrowsePage /></MemoryRouter>);
    expect(await screen.findByText('Unclassified')).toBeTruthy();
  });

  it('quotes item prices in the selected currency', async () => {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><ItemBrowsePage /></MemoryRouter>);
    await screen.findByText('Skin');
    fireEvent.change(screen.getByLabelText('ux.selectedCurrency'), { target: { value: 'JPY' } });
    await waitFor(() => expect(purchases.quote).toHaveBeenCalledWith({ amount: 10, sourceCurrency: 'MYR', currency: 'JPY' }));
  });
});

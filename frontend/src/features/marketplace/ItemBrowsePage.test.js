import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ItemBrowsePage from './ItemBrowsePage';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }) }));
jest.mock('../../api/client', () => ({ errorMessage: (err) => err.message }));
jest.mock('../../api/modules', () => ({ items: { list: jest.fn() }, purchases: { quote: jest.fn() } }));
jest.mock('../../auth/AuthContext', () => ({
  hasRole: (user, role) => (user?.roles || []).includes(role),
  useAuth: jest.fn(),
}));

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

  it('renders the item manager in manage mode for the signed-in user', async () => {
    render(
      <MemoryRouter initialEntries={['/items?creatorId=self&manage=1']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ItemBrowsePage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('social.myItems')).toBeTruthy();
    expect(await screen.findByText('Skin')).toBeTruthy();
    expect(items.list).toHaveBeenCalledWith(expect.objectContaining({ creator_id: 1 }), expect.anything());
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

  it('applies the compact search input as a q filter', async () => {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><ItemBrowsePage /></MemoryRouter>);
    await screen.findByText('Skin');
    fireEvent.change(screen.getByLabelText('items.searchPlaceholder'), { target: { value: 'painting' } });
    fireEvent.click(screen.getByRole('button', { name: 'common.apply' }));
    await waitFor(() => expect(items.list).toHaveBeenCalledWith(expect.objectContaining({ q: 'painting', sort: 'createdAt', dir: 'desc' }), expect.anything()));
  });

  it('clears the q filter from the compact search input', async () => {
    render(<MemoryRouter initialEntries={['/items?q=skin']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><ItemBrowsePage /></MemoryRouter>);
    await screen.findByText('Skin');
    fireEvent.click(screen.getByRole('button', { name: 'common.reset' }));
    await waitFor(() => {
      const calls = items.list.mock.calls;
      expect(calls[calls.length - 1][0].q).toBeUndefined();
    });
  });

  it('filters by type and sorts through sidebar links', async () => {
    render(<MemoryRouter initialEntries={['/items?q=skin&type=commission&sort=itemName&dir=asc']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><ItemBrowsePage /></MemoryRouter>);
    await screen.findByText('Skin');
    fireEvent.click(screen.getByRole('link', { name: 'items.skin' }));
    await waitFor(() => expect(items.list).toHaveBeenCalledWith(expect.objectContaining({ q: 'skin', item_type: 'skin', sort: 'itemName', dir: 'asc' }), expect.anything()));
    fireEvent.click(screen.getByRole('link', { name: 'common.sortPrice' }));
    await waitFor(() => {
      const calls = items.list.mock.calls;
      const params = calls[calls.length - 1][0];
      expect(params).toEqual(expect.objectContaining({ q: 'skin', sort: 'price', dir: 'asc' }));
      expect(params.item_type).toBeUndefined();
    });
  });
});

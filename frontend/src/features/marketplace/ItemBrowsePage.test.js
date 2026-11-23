import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ItemBrowsePage from './ItemBrowsePage';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }) }));
jest.mock('../../api/client', () => ({ errorMessage: (err) => err.message }));
jest.mock('../../api/modules', () => ({ items: { list: jest.fn() } }));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));

import { items } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

describe('ItemBrowsePage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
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
});

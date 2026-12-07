import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CreatorItemManagePage from './CreatorItemManagePage';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }) }));
jest.mock('../../api/client', () => ({ errorMessage: (err) => err.message, fieldErrors: () => ({}) }));
jest.mock('../../api/modules', () => ({ items: { list: jest.fn(), create: jest.fn(), update: jest.fn(), remove: jest.fn() } }));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn(), hasRole: (u, r) => (u?.roles || []).includes(r) }));

import { items } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

describe('CreatorItemManagePage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    useAuth.mockReturnValue({ user: { id: 7, accountStatus: 'active', roles: ['creator'] } });
    items.list.mockResolvedValue({ data: [{ id: 1, itemName: 'Comm', itemType: 'commission', price: 5, creatorId: 7 }], meta: { page: 1, limit: 20, total: 1, hasMore: false } });
    items.create.mockResolvedValue({ data: {} });
  });

  it('loads and creates item', async () => {
    items.list.mockRejectedValueOnce(new Error('bad'));
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><CreatorItemManagePage /></MemoryRouter>);
    expect(await screen.findByText('bad')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    await screen.findByText('Comm');
    fireEvent.change(screen.getByLabelText('items.itemName'), { target: { value: 'New' } });
    fireEvent.change(screen.getByLabelText('items.price'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'items.create' }));
    await waitFor(() => expect(items.create).toHaveBeenCalled());
  });

  it('clears text inputs with the inline reset button', async () => {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><CreatorItemManagePage /></MemoryRouter>);
    await screen.findByText('Comm');
    const name = screen.getByLabelText('items.itemName');
    fireEvent.change(name, { target: { value: 'New' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'common.reset' })[0]);
    expect(name.value).toBe('');
  });
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SkinPickerPage from './SkinPickerPage';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }) }));
jest.mock('../../api/client', () => ({ errorMessage: (err) => err.message, fieldErrors: () => ({}) }));
jest.mock('../../api/modules', () => ({ skins: { list: jest.fn(), apply: jest.fn(), reset: jest.fn() }, purchases: { mine: jest.fn() } }));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));

import { skins, purchases } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

describe('SkinPickerPage', () => {
  const reloadUser = jest.fn();
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    useAuth.mockReturnValue({ user: { id: 1, accountStatus: 'active', profileSkin: null }, reloadUser });
    skins.list.mockResolvedValue({ data: [{ id: 11, itemName: 'Dark', price: 0 }], meta: { page: 1, limit: 20, total: 1, hasMore: false } });
    purchases.mine.mockResolvedValue({ data: [{ itemId: 11, paymentStatus: 'paid' }] });
    skins.apply.mockResolvedValue({});
  });

  it('loads skins and applies one', async () => {
    skins.list.mockRejectedValueOnce(new Error('skin err'));
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><SkinPickerPage /></MemoryRouter>);
    expect(await screen.findByText('skin err')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    await screen.findByText('Dark');
    fireEvent.click(screen.getByRole('button', { name: 'skins.apply' }));
    await waitFor(() => expect(skins.apply).toHaveBeenCalledWith(11));
  });
});

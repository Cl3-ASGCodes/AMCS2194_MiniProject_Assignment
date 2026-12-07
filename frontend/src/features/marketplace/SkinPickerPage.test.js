import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SkinPickerPage from './SkinPickerPage';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }) }));
jest.mock('../../api/client', () => ({ errorMessage: (err) => err.message, errorCode: (err) => err?.response?.data?.error?.code, fieldErrors: () => ({}) }));
jest.mock('../../api/modules', () => ({ skins: { list: jest.fn(), apply: jest.fn(), reset: jest.fn() }, purchases: { mine: jest.fn() } }));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));
const mockNotify = jest.fn();
jest.mock('../../components/Toast', () => ({ useToast: () => ({ notify: mockNotify, dismiss: jest.fn() }) }));

import { skins, purchases } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

const renderPage = () => render(
  <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <SkinPickerPage />
  </MemoryRouter>,
);

describe('SkinPickerPage', () => {
  const reloadUser = jest.fn();
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    useAuth.mockReturnValue({ user: { id: 1, accountStatus: 'active', profileSkin: null }, reloadUser });
    skins.list.mockResolvedValue({ data: [{ id: 11, itemName: 'Dark', price: 0 }], meta: { page: 1, limit: 20, total: 1, hasMore: false } });
    purchases.mine.mockResolvedValue({ data: [{ itemId: 11, paymentStatus: 'paid' }] });
    skins.apply.mockResolvedValue({});
    skins.reset.mockResolvedValue({});
  });

  it('loads skins and applies one', async () => {
    skins.list.mockRejectedValueOnce(new Error('skin err'));
    renderPage();
    expect(await screen.findByText('skin err')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    await screen.findAllByText('Dark');
    fireEvent.click(screen.getByRole('button', { name: 'skins.apply' }));
    await waitFor(() => expect(skins.apply).toHaveBeenCalledWith(11));
    expect(mockNotify).toHaveBeenCalledWith('skins.applySuccess', 'success');
  });

  it('previews a different skin before applying it', async () => {
    skins.list.mockResolvedValue({
      data: [{ id: 11, itemName: 'Dark', price: 0 }, { id: 12, itemName: 'Neon', price: 15 }],
      meta: { page: 1, limit: 20, total: 2, hasMore: false },
    });
    purchases.mine.mockResolvedValue({ data: [{ itemId: 11, paymentStatus: 'paid' }, { itemId: 12, paymentStatus: 'paid' }] });
    renderPage();
    await screen.findByText('Neon');
    fireEvent.click(screen.getByRole('button', { name: 'skins.preview: Neon' }));
    fireEvent.click(screen.getByRole('button', { name: 'skins.apply' }));
    await waitFor(() => expect(skins.apply).toHaveBeenCalledWith(12));
  });

  it('confirms before resetting the active skin', async () => {
    useAuth.mockReturnValue({ user: { id: 1, accountStatus: 'active', profileSkin: { id: 11 } }, reloadUser });
    renderPage();
    await screen.findAllByText('Dark');
    fireEvent.click(screen.getAllByRole('button', { name: 'skins.reset' })[0]);
    expect(await screen.findByText('skins.resetMessage')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'skins.reset' })[1]);
    await waitFor(() => expect(skins.reset).toHaveBeenCalled());
    expect(mockNotify).toHaveBeenCalledWith('skins.resetSuccess', 'success');
  });
});

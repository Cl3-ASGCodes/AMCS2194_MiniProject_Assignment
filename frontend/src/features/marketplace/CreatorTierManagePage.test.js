import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CreatorTierManagePage from './CreatorTierManagePage';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }) }));
jest.mock('../../api/client', () => ({ errorCode: () => null, errorMessage: (err) => err.message, fieldErrors: () => ({}) }));
jest.mock('../../api/modules', () => ({ tiers: { list: jest.fn(), create: jest.fn(), update: jest.fn(), remove: jest.fn() } }));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));

import { tiers } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

describe('CreatorTierManagePage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    useAuth.mockReturnValue({ user: { id: 7, accountStatus: 'active', roles: ['creator'] } });
    tiers.list.mockResolvedValue({ data: [{ id: 1, tierName: 'Basic', price: 1, billingCycle: 'monthly', benefits: 'b' }], meta: { page: 1, limit: 20, total: 1, hasMore: false } });
    tiers.create.mockResolvedValue({ data: {} });
  });

  it('loads, retries, and creates tier', async () => {
    tiers.list.mockRejectedValueOnce(new Error('fail'));
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><CreatorTierManagePage /></MemoryRouter>);
    expect(await screen.findByText('fail')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    await screen.findByText('Basic');
    fireEvent.change(screen.getByLabelText('tiers.tierName'), { target: { value: 'Pro' } });
    fireEvent.change(screen.getByLabelText('tiers.price'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'tiers.create' }));
    await waitFor(() => expect(tiers.create).toHaveBeenCalled());
  });

  it('updates the live tier preview from the form', async () => {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><CreatorTierManagePage /></MemoryRouter>);
    await screen.findByText('Basic');
    fireEvent.change(screen.getByLabelText('tiers.tierName'), { target: { value: 'Draft' } });
    fireEvent.change(screen.getByLabelText('tiers.price'), { target: { value: '12.5' } });
    expect(screen.getByText('Draft')).toBeTruthy();
    expect(screen.getByText(/12\.50/)).toBeTruthy();
  });

  it('requires confirmation before deleting a tier', async () => {
    tiers.remove.mockResolvedValue({ data: { deleted: true } });
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><CreatorTierManagePage /></MemoryRouter>);
    await screen.findByText('Basic');
    fireEvent.click(screen.getAllByRole('button', { name: 'tiers.delete' })[0]);
    expect(tiers.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole('button', { name: 'tiers.delete' })[1]);
    await waitFor(() => expect(tiers.remove).toHaveBeenCalledWith(1));
  });

  it('clears text inputs with the inline reset button', async () => {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><CreatorTierManagePage /></MemoryRouter>);
    await screen.findByText('Basic');
    const name = screen.getByLabelText('tiers.tierName');
    fireEvent.change(name, { target: { value: 'Pro' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'common.reset' })[0]);
    expect(name.value).toBe('');
  });
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TipPage from './TipPage';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }) }));
jest.mock('../../api/client', () => ({
  errorCode: (err) => err?.response?.data?.error?.code,
  errorMessage: (err) => err.message,
  fieldErrors: () => ({}),
}));
jest.mock('../../api/modules', () => ({ tips: { create: jest.fn() } }));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));

import { tips } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';

describe('TipPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuth.mockReturnValue({ user: { id: 1, accountStatus: 'active' } });
    tips.create.mockResolvedValue({ data: { charge: { ref: 't1', status: 'paid', amountCharged: 5, currency: 'MYR' }, tip: { paymentStatus: 'paid' } } });
  });

  it('honors creatorId query param and submits', async () => {
    render(<MemoryRouter initialEntries={['/tips?creatorId=42']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><TipPage /></MemoryRouter>);
    expect(screen.queryByLabelText('tips.creatorId')).toBeNull();
    expect(screen.getAllByRole('button', { name: '5 MYR' }).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText('tips.amount'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'tips.send' }));
    await waitFor(() => expect(tips.create).toHaveBeenCalledWith(expect.objectContaining({ creatorId: 42, amount: 5 }), { failPayment: false }));
    expect((await screen.findAllByText('tips.success')).length).toBeGreaterThan(0);
  });

  it('clears the amount with the inline reset button', async () => {
    render(<MemoryRouter initialEntries={['/tips?creatorId=42']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><TipPage /></MemoryRouter>);
    const amount = screen.getByLabelText('tips.amount');
    fireEvent.change(amount, { target: { value: '5' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'common.reset' })[0]);
    expect(amount.value).toBe('');
  });
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { errorMessage } from '../api/client';
import { purchases } from '../api/modules';
import { formatMoney } from './ui';
import CurrencySelect from './CurrencySelect';
import LocalizedMoney, { clearQuoteCache } from './LocalizedMoney';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => key,
    i18n: { language: 'en' },
  }),
}));

jest.mock('../api/client', () => ({
  errorMessage: (err) => err?.message || 'error',
}));

jest.mock('../api/modules', () => ({
  purchases: { quote: jest.fn() },
}));

describe('currency controls', () => {
  beforeEach(() => {
    purchases.quote.mockReset();
    clearQuoteCache();
  });

  it('renders the shared currency options and reports changes', () => {
    const onChange = jest.fn();
    render(<CurrencySelect value="MYR" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('ux.selectedCurrency'), { target: { value: 'JPY' } });
    expect(onChange).toHaveBeenCalledWith('JPY');
    expect(screen.getByRole('option', { name: 'JPY' })).toBeTruthy();
  });

  it('uses a backend quote for localized prices', async () => {
    purchases.quote.mockResolvedValue({ data: { amountCharged: 42, currency: 'USD' } });
    render(<LocalizedMoney value={10} currency="USD" />);
    await waitFor(() => expect(purchases.quote).toHaveBeenCalledTimes(1));
    expect(purchases.quote).toHaveBeenCalledWith({ amount: 10, sourceCurrency: 'MYR', currency: 'USD' });
    expect(await screen.findByText(formatMoney(42, 'USD', 'en'))).toBeTruthy();
    expect(screen.getByText('ux.localizedPrice')).toBeTruthy();
  });

  it('does not quote when the target matches the source currency', () => {
    render(<LocalizedMoney value={10} currency="MYR" />);
    expect(purchases.quote).not.toHaveBeenCalled();
  });

  it('deduplicates concurrent quotes with the same parameters', async () => {
    purchases.quote.mockResolvedValue({ data: { amountCharged: 42, currency: 'USD' } });
    render(
      <>
        <LocalizedMoney value={10} currency="USD" />
        <LocalizedMoney value={10} currency="USD" />
      </>,
    );
    await waitFor(() => expect(purchases.quote).toHaveBeenCalledTimes(1));
    expect((await screen.findAllByText(formatMoney(42, 'USD', 'en'))).length).toBe(2);
  });

  it('falls back to the base price when conversion fails', async () => {
    purchases.quote.mockRejectedValue(new Error('quote failed'));
    const { container } = render(<LocalizedMoney value={10} currency="USD" />);
    expect(await screen.findByText('quote failed')).toBeTruthy();
    expect(container.textContent).toContain('10.00');
    expect(errorMessage(new Error('quote failed'))).toBe('quote failed');
  });
});

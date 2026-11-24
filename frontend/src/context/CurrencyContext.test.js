import { fireEvent, render, screen } from '@testing-library/react';
import { CurrencyProvider, useCurrency } from './CurrencyContext';

function Probe() {
  const { currency, setCurrency } = useCurrency();
  return <button type="button" onClick={() => setCurrency('JPY')}>{currency}</button>;
}

beforeEach(() => {
  window.localStorage.clear();
});

test('stores the selected currency', () => {
  render(<CurrencyProvider><Probe /></CurrencyProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'MYR' }));
  expect(screen.getByRole('button', { name: 'JPY' })).toBeTruthy();
  expect(window.localStorage.getItem('acg:currency')).toBe('JPY');
});

test('restores a stored currency', () => {
  window.localStorage.setItem('acg:currency', 'EUR');
  render(<CurrencyProvider><Probe /></CurrencyProvider>);
  expect(screen.getByRole('button', { name: 'EUR' })).toBeTruthy();
});

test('ignores invalid stored currencies', () => {
  window.localStorage.setItem('acg:currency', 'INVALID');
  render(<CurrencyProvider><Probe /></CurrencyProvider>);
  expect(screen.getByRole('button', { name: 'MYR' })).toBeTruthy();
});

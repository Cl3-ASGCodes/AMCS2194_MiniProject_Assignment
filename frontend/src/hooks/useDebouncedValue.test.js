import { act, render, screen } from '@testing-library/react';
import useDebouncedValue from './useDebouncedValue';

function Harness({ value }) {
  const debounced = useDebouncedValue(value, 300);
  return <span data-testid="debounced">{debounced}</span>;
}

describe('useDebouncedValue', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('delays updates and cancels superseded values', () => {
    const { rerender } = render(<Harness value="first" />);
    expect(screen.getByTestId('debounced').textContent).toBe('first');

    rerender(<Harness value="second" />);
    rerender(<Harness value="third" />);
    act(() => jest.advanceTimersByTime(299));
    expect(screen.getByTestId('debounced').textContent).toBe('first');

    act(() => jest.advanceTimersByTime(1));
    expect(screen.getByTestId('debounced').textContent).toBe('third');
  });
});

import { act, render, screen, waitFor } from '@testing-library/react';
import { useEffect, useRef } from 'react';
import useAsyncSections, { clearAsyncSectionCache } from './useAsyncSections';

function Harness({ loaders, params, controls }) {
  const { sections, retry } = useAsyncSections(loaders, params, { formatError: (err) => err.message });
  const retryRef = useRef(retry);
  retryRef.current = retry;

  useEffect(() => {
    if (controls) controls.current = { retry: (name) => retryRef.current(name) };
  }, [controls]);

  return (
    <div>
      {Object.entries(sections).map(([name, section]) => {
        const shown = section.data === null || section.data === undefined
          ? ''
          : Array.isArray(section.data)
            ? section.data.join(',')
            : typeof section.data === 'object'
              ? JSON.stringify(section.data)
              : String(section.data);
        return (
          <div key={name}>
            <span data-testid={`${name}-data`}>{shown}</span>
            <span data-testid={`${name}-error`}>{section.error}</span>
            <span data-testid={`${name}-meta`}>{section.meta ? String(section.meta.total ?? '') : ''}</span>
            <button type="button" onClick={() => retryRef.current(name)}>{`retry-${name}`}</button>
          </div>
        );
      })}
    </div>
  );
}

describe('useAsyncSections', () => {
  beforeEach(() => clearAsyncSectionCache());

  it('normalizes envelopes, exposes meta and passes signals', async () => {
    const list = jest.fn(async (_params, options) => ({
      data: ['first'],
      meta: { total: 1 },
      signal: Boolean(options.signal),
    }));
    render(<Harness loaders={{ list }} params={{ page: 1 }} />);

    await waitFor(() => expect(screen.getByTestId('list-data').textContent).toBe('first'));
    expect(screen.getByTestId('list-meta').textContent).toBe('1');
    expect(list).toHaveBeenCalledWith({ page: 1 }, expect.objectContaining({ signal: expect.anything() }));
  });

  it('accepts raw results without an envelope', async () => {
    const detail = jest.fn(async () => ({ id: 1, name: 'Raw' }));
    render(<Harness loaders={{ detail }} params={{ id: 1 }} />);
    await waitFor(() => expect(screen.getByTestId('detail-data').textContent).toBe('{"id":1,"name":"Raw"}'));
  });

  it('reuses cached data across remounts', async () => {
    const list = jest.fn(async () => ({ data: 'cached' }));
    const first = render(<Harness loaders={{ list }} params={{ scope: 'cache' }} />);
    await waitFor(() => expect(screen.getByTestId('list-data').textContent).toBe('cached'));
    first.unmount();

    render(<Harness loaders={{ list }} params={{ scope: 'cache' }} />);
    await waitFor(() => expect(screen.getByTestId('list-data').textContent).toBe('cached'));
    expect(list).toHaveBeenCalledTimes(1);
  });

  it('retries a failed section', async () => {
    const list = jest.fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ data: 'recovered' });
    render(<Harness loaders={{ list }} params={{ scope: 'retry' }} />);

    await waitFor(() => expect(screen.getByTestId('list-error').textContent).toBe('boom'));
    act(() => screen.getByText('retry-list').click());
    await waitFor(() => expect(screen.getByTestId('list-data').textContent).toBe('recovered'));
    expect(screen.getByTestId('list-error').textContent).toBe('');
  });

  it('aborts stale requests when params change', async () => {
    const pending = [];
    const signals = [];
    const list = jest.fn((params, options) => new Promise((resolve, reject) => {
      pending.push({ resolve, reject });
      signals.push(options.signal);
      options.signal.addEventListener('abort', () => {
        const error = new Error('cancelled');
        error.code = 'ERR_CANCELED';
        reject(error);
      });
    }));

    const { rerender } = render(<Harness loaders={{ list }} params={{ scope: 'abort', generation: 1 }} />);
    expect(pending).toHaveLength(1);
    rerender(<Harness loaders={{ list }} params={{ scope: 'abort', generation: 2 }} />);

    expect(signals[0].aborted).toBe(true);
    expect(pending).toHaveLength(2);
    await act(async () => { pending[1].resolve({ data: 'second' }); });
    await waitFor(() => expect(screen.getByTestId('list-data').textContent).toBe('second'));
  });
});

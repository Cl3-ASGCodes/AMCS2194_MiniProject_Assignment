import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import PageState from './PageState';
import Pagination from './Pagination';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options) => (options ? `${key}:${options.page}/${options.pages}` : key),
  }),
}));

describe('shared list state components', () => {
  it('renders loading, empty and error states', () => {
    const { rerender } = render(<PageState loading />);
    expect(screen.getByText('common.loading')).toBeTruthy();

    rerender(<PageState empty emptyText="custom.empty" />);
    expect(screen.getByText('custom.empty')).toBeTruthy();

    rerender(<PageState error="boom" />);
    expect(screen.getByText('boom')).toBeTruthy();
  });

  it('renders skeleton blocks inside the loading status when requested', () => {
    const { container, rerender } = render(<PageState loading skeleton />);
    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.getByText('common.loading')).toBeTruthy();
    expect(container.querySelectorAll('.skeleton').length).toBe(3);
    expect(container.querySelector('.spinner')).toBeNull();

    rerender(<PageState loading skeleton skeletonRows={5} />);
    expect(container.querySelectorAll('.skeleton').length).toBe(5);
  });

  it('supports render-prop children for deferred rendering', () => {
    const child = jest.fn(() => <p data-testid="child">ready</p>);
    const { rerender } = render(<PageState loading>{child}</PageState>);
    expect(child).not.toHaveBeenCalled();

    rerender(<PageState>{child}</PageState>);
    expect(child).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('child').textContent).toBe('ready');
  });

  it('calls retry from the error state', () => {
    const onRetry = jest.fn();
    render(<PageState error="boom" onRetry={onRetry} />);
    fireEvent.click(screen.getByText('common.retry'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('disables pagination edges from meta', () => {
    const first = { page: 1, limit: 20, total: 45, hasMore: true };
    const { rerender } = render(<Pagination meta={first} onChange={jest.fn()} />);
    expect(screen.getByText('common.pageOf:1/3')).toBeTruthy();
    expect(screen.getByText('common.prev').disabled).toBe(true);
    expect(screen.getByText('common.next').disabled).toBe(false);

    rerender(<Pagination meta={{ ...first, page: 3, hasMore: false }} onChange={jest.fn()} />);
    expect(screen.getByText('common.next').disabled).toBe(true);
  });

  it('supports first/last controls and normalizes out-of-range pages', async () => {
    const onChange = jest.fn();
    const meta = { page: 2, limit: 20, total: 60, hasMore: true };
    render(<Pagination meta={meta} onChange={onChange} />);

    fireEvent.click(screen.getByLabelText('common.first'));
    expect(onChange).toHaveBeenCalledWith({ page: 1 });
    fireEvent.click(screen.getByLabelText('common.last'));
    expect(onChange).toHaveBeenCalledWith({ page: 3 });

    const normalized = jest.fn();
    render(<Pagination meta={{ ...meta, page: 9 }} onChange={normalized} />);
    await waitFor(() => expect(normalized).toHaveBeenCalledWith({ page: 3 }));
  });
});

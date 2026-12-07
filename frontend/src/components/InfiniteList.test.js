import { act, fireEvent, render, screen } from '@testing-library/react';
import InfiniteList from './InfiniteList';

describe('InfiniteList', () => {
  const originalObserver = window.IntersectionObserver;

  afterEach(() => {
    window.IntersectionObserver = originalObserver;
  });

  it('renders each item through renderItem', () => {
    const renderItem = jest.fn((item, index) => <p>{`${index}:${item.name}`}</p>);
    render(
      <InfiniteList
        ariaLabel="Results"
        items={[{ id: 1, name: 'First' }, { id: 2, name: 'Second' }]}
        renderItem={renderItem}
      />,
    );
    expect(screen.getByRole('list', { name: 'Results' })).toBeTruthy();
    expect(screen.getByText('0:First')).toBeTruthy();
    expect(screen.getByText('1:Second')).toBeTruthy();
    expect(renderItem).toHaveBeenCalledTimes(2);
  });

  it('renders a fallback load-more button when onLoadMore is supplied', () => {
    const onLoadMore = jest.fn();
    const { container } = render(
      <InfiniteList items={[]} renderItem={() => null} onLoadMore={onLoadMore} loadMoreLabel="More posts" />,
    );
    expect(container.querySelector('.infinite-list')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'More posts' }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it('observes the sentinel with IntersectionObserver when available', () => {
    let notify;
    const observe = jest.fn();
    const disconnect = jest.fn();
    window.IntersectionObserver = jest.fn((callback) => {
      notify = callback;
      return { observe, disconnect };
    });
    const onLoadMore = jest.fn();
    const { container } = render(
      <InfiniteList items={[]} renderItem={() => null} hasMore onLoadMore={onLoadMore} />,
    );
    expect(container.querySelector('.infinite-sentinel')).toBeTruthy();
    expect(observe).toHaveBeenCalled();
    act(() => notify([{ isIntersecting: true }]));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });
});

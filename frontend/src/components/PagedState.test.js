import { fireEvent, render, screen } from '@testing-library/react';
import PagedState from './PagedState';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options) => (key === 'common.pageOf' ? `${options.page}/${options.pages}` : key),
    i18n: { language: 'en' },
  }),
}));

describe('PagedState', () => {
  it('renders children and paginates when not blocked', () => {
    const onPageChange = jest.fn();
    render(
      <PagedState
        loading={false}
        error=""
        empty={false}
        meta={{ page: 1, limit: 1, total: 2 }}
        onPageChange={onPageChange}
      >
        Body
      </PagedState>,
    );
    expect(screen.getByText('Body')).toBeTruthy();
    fireEvent.click(screen.getByText('common.next'));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('hides pagination while loading', () => {
    render(
      <PagedState loading error="" empty={false} meta={{ page: 1 }} onPageChange={jest.fn()}>
        Body
      </PagedState>,
    );
    expect(screen.getByText('common.loading')).toBeTruthy();
    expect(screen.queryByText('common.next')).toBeNull();
  });

  it('hides pagination when empty', () => {
    render(
      <PagedState loading={false} error="" empty emptyText="Nothing" meta={{ page: 1 }} onPageChange={jest.fn()}>
        Body
      </PagedState>,
    );
    expect(screen.getByText('Nothing')).toBeTruthy();
    expect(screen.queryByText('common.next')).toBeNull();
  });
});

import PageState from './PageState';
import Pagination from './Pagination';

export default function PagedState({ meta, onPageChange, children, ...stateProps }) {
  return (
    <PageState {...stateProps}>
      {() => (
        <>
          {typeof children === 'function' ? children() : children}
          <Pagination meta={meta} onChange={({ page }) => onPageChange(page)} />
        </>
      )}
    </PageState>
  );
}

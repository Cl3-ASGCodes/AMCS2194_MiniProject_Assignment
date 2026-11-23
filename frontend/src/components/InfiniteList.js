import { Fragment, useEffect, useRef } from 'react';

export default function InfiniteList({
  items = [],
  renderItem,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  loadMoreLabel,
  ariaLabel,
}) {
  const sentinelRef = useRef(null);

  useEffect(() => {
    if (!hasMore || !onLoadMore || typeof IntersectionObserver === 'undefined') return undefined;
    const node = sentinelRef.current;
    if (!node) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (!loadingMore && entries.some((entry) => entry.isIntersecting)) onLoadMore();
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, onLoadMore]);

  return (
    <div className="infinite-list" aria-label={ariaLabel} role={ariaLabel ? 'list' : undefined}>
      {items.map((item, index) => (
        <Fragment key={item?.id ?? index}>{typeof renderItem === 'function' ? renderItem(item, index) : null}</Fragment>
      ))}
      {hasMore && <div className="infinite-sentinel" ref={sentinelRef} aria-hidden="true" />}
      {onLoadMore && (
        <div className="load-more">
          <button type="button" onClick={() => onLoadMore()} disabled={loadingMore}>{loadMoreLabel || 'Load more'}</button>
        </div>
      )}
    </div>
  );
}

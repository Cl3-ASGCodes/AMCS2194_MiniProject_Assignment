import { useCallback, useEffect, useState } from 'react';

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

// The shell rail is fixed-width on desktop, icon-only at medium widths, and
// hidden (replaced by the bottom bar) on phones. Estimate the page padding too
// so the measured width matches the real card grid.
export const shellReserve = (viewportWidth) => {
  const rail = viewportWidth >= 1100 ? 240 : viewportWidth >= 768 ? 76 : 0;
  const padding = viewportWidth >= 768
    ? Math.min(72, Math.max(24, viewportWidth * 0.06))
    : 24;
  return rail + padding;
};

/**
 * Pure calculation of how many items fit on one page.
 *
 * Columns come from the available width divided by the minimum card width;
 * rows come from the available height divided by an estimated card/row height.
 * Both are clamped so pagination never becomes absurdly small or huge.
 */
export function computeResponsivePageSize({
  viewportWidth = 1280,
  viewportHeight = 900,
  minItemWidth = 220,
  itemHeight = 320,
  gap = 16,
  minColumns = 1,
  maxColumns = 12,
  minRows = 2,
  maxRows = 6,
  min = 4,
  max = 60,
  horizontalReserve = null,
  verticalReserve = 300,
  fixedColumns = null,
  fixedRows = null,
} = {}) {
  const reserve = typeof horizontalReserve === 'function'
    ? horizontalReserve(viewportWidth)
    : (horizontalReserve == null ? shellReserve(viewportWidth) : horizontalReserve);
  const usableWidth = Math.max(0, viewportWidth - reserve);
  const resolvedMinItemWidth = typeof minItemWidth === 'function'
    ? minItemWidth(viewportWidth)
    : minItemWidth;
  const columns = fixedColumns
    ? fixedColumns
    : clamp(Math.floor((usableWidth + gap) / (resolvedMinItemWidth + gap)), minColumns, maxColumns);

  const usableHeight = Math.max(0, viewportHeight - verticalReserve);
  const rows = fixedRows
    ? fixedRows
    : clamp(Math.round(usableHeight / (itemHeight + gap)), minRows, maxRows);

  return clamp(columns * rows, min, max);
}

/**
 * Returns a viewport-aware page size. Recomputes (debounced) whenever the
 * window is resized so grids/paginations auto-fit the current screen.
 */
export default function useResponsivePageSize({
  minItemWidth = 220,
  itemHeight = 320,
  gap = 16,
  minColumns = 1,
  maxColumns = 12,
  minRows = 2,
  maxRows = 6,
  min = 4,
  max = 60,
  horizontalReserve = null,
  verticalReserve = 300,
  fixedColumns = null,
  fixedRows = null,
  debounceMs = 150,
} = {}) {
  const compute = useCallback(() => computeResponsivePageSize({
    viewportWidth: typeof window === 'undefined' ? 1280 : window.innerWidth,
    viewportHeight: typeof window === 'undefined' ? 900 : window.innerHeight,
    minItemWidth,
    itemHeight,
    gap,
    minColumns,
    maxColumns,
    minRows,
    maxRows,
    min,
    max,
    horizontalReserve,
    verticalReserve,
    fixedColumns,
    fixedRows,
  }), [
    minItemWidth, itemHeight, gap, minColumns, maxColumns, minRows, maxRows,
    min, max, horizontalReserve, verticalReserve, fixedColumns, fixedRows,
  ]);

  const [size, setSize] = useState(compute);

  useEffect(() => {
    let timer;
    const handleResize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setSize(compute()), debounceMs);
    };

    setSize(compute());
    window.addEventListener('resize', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
    };
  }, [compute, debounceMs]);

  return size;
}

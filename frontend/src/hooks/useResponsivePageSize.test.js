import { computeResponsivePageSize, shellReserve } from './useResponsivePageSize';

describe('computeResponsivePageSize', () => {
  it('fits fewer, larger cards on a small viewport than on a large one', () => {
    const mobile = computeResponsivePageSize({
      viewportWidth: 390,
      viewportHeight: 844,
      minItemWidth: 160,
      itemHeight: 280,
      minRows: 2,
      maxRows: 5,
      min: 8,
      max: 48,
    });
    const desktop = computeResponsivePageSize({
      viewportWidth: 1600,
      viewportHeight: 1000,
      minItemWidth: 160,
      itemHeight: 280,
      minRows: 2,
      maxRows: 5,
      min: 8,
      max: 48,
    });

    expect(mobile).toBeGreaterThanOrEqual(8);
    expect(desktop).toBeGreaterThan(mobile);
  });

  it('supports width-based reserves and card widths for railed layouts', () => {
    // Marketplace-style page: filter rail (244px) reserved only above 900px,
    // narrower cards at <=768px to mirror the CSS grid breakpoints.
    const pageSize = (viewportWidth, viewportHeight = 900) => computeResponsivePageSize({
      viewportWidth,
      viewportHeight,
      minItemWidth: (width) => (width <= 768 ? 160 : 210),
      gap: 16,
      itemHeight: 360,
      minRows: 2,
      maxRows: 4,
      min: 6,
      max: 36,
      horizontalReserve: (width) => shellReserve(width) + (width > 900 ? 244 : 0),
      verticalReserve: 420,
    });

    // 1440px: usable 884px -> 3 columns of 210px; rows clamp to 2 -> 6.
    expect(pageSize(1440)).toBe(6);
    // 768px: no rail reserve, 160px cards -> 3 columns; rows clamp to 2 -> 6.
    expect(pageSize(768)).toBe(6);
    // 390px: single narrow column, page-size floor applies.
    expect(pageSize(390, 844)).toBe(6);
    // Shorter viewports never grow the page beyond the row clamp.
    expect(pageSize(1440, 500)).toBe(6);
  });

  it('respects fixed column and row counts', () => {
    expect(computeResponsivePageSize({
      viewportWidth: 1440,
      viewportHeight: 900,
      fixedColumns: 1,
      fixedRows: 4,
      min: 1,
      max: 60,
    })).toBe(4);
  });

  it('clamps the result between the min and max bounds', () => {
    expect(computeResponsivePageSize({
      viewportWidth: 200,
      viewportHeight: 200,
      minItemWidth: 400,
      itemHeight: 900,
      min: 6,
      max: 60,
    })).toBe(6);

    expect(computeResponsivePageSize({
      viewportWidth: 5000,
      viewportHeight: 5000,
      minItemWidth: 100,
      itemHeight: 100,
      max: 30,
    })).toBe(30);
  });
});

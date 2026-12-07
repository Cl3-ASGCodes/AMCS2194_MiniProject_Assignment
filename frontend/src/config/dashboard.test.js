import { RANGES, rangeParams } from './dashboard';

describe('dashboard ranges', () => {
  it('exposes the supported range keys', () => {
    expect(RANGES).toEqual(['7d', '30d', '90d']);
  });

  it('builds ISO date params for each range', () => {
    expect(rangeParams('7d')).toMatchObject({ page: 1, limit: 10 });
    expect(rangeParams('30d', 3)).toMatchObject({ page: 3, limit: 10 });
    expect(rangeParams('90d')).toMatchObject({ page: 1, limit: 10 });
  });

  it('uses the full selected window', () => {
    const params = rangeParams('30d', 2);
    const from = Date.parse(params.from);
    const to = Date.parse(params.to);
    expect(Number.isNaN(from)).toBe(false);
    expect(Number.isNaN(to)).toBe(false);
    expect(to - from).toBe(30 * 86_400_000);
  });
});

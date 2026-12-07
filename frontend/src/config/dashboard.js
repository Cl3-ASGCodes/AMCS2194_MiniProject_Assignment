export const DAY = 86_400_000;
export const RANGES = ['7d', '30d', '90d'];

export const rangeParams = (range, page = 1, limit = 10) => {
  const days = range === '90d' ? 90 : range === '30d' ? 30 : 7;
  const to = new Date();
  const from = new Date(to.getTime() - days * DAY);
  return { from: from.toISOString(), to: to.toISOString(), page, limit };
};

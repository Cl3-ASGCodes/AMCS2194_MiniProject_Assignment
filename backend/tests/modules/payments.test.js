jest.mock('../../src/services/fx', () => ({
  convert: jest.fn(async (amount, from, to) => {
    const rates = { USD: 1, MYR: 4.5, SGD: 1.35, JPY: 150, EUR: 0.9 };
    return (Number(amount) / rates[from]) * rates[to];
  }),
}));

const payments = require('../../src/services/payments');
const purchases = require('../../src/modules/purchases/purchases.service');

test('routes are chosen from country and currency', () => {
  expect(payments.pickRoute({ country: 'MY', currency: 'USD' })).toBe('local-my');
  expect(payments.pickRoute({ country: 'SG', currency: 'USD' })).toBe('apac');
  expect(payments.pickRoute({ country: 'US', currency: 'JPY' })).toBe('apac');
  expect(payments.pickRoute({ country: 'US', currency: 'USD' })).toBe('global');
});

test('quote converts to MYR and charges a 6% platform fee', async () => {
  const q = await payments.quote({ amount: 10, sourceCurrency: 'USD', currency: 'MYR', country: 'MY' });
  expect(q.amountBaseMYR).toBe(45);
  expect(q.platformFeeMYR).toBe(2.7);
  expect(q.route).toBe('local-my');
});

test('quote rejects unsupported currencies with 422', async () => {
  await expect(payments.quote({ amount: 10, currency: 'BTC' })).rejects.toMatchObject({ status: 422 });
});

test('a .13 base amount deterministically fails', async () => {
  const failed = await payments.charge({ amount: 1.13, currency: 'MYR' });
  const paid = await payments.charge({ amount: 1.12, currency: 'MYR' });
  expect(failed.status).toBe('failed');
  expect(paid.status).toBe('paid');
  expect(failed.ref).toMatch(/^mock_\d+_[a-f0-9]+$/);
});

test('charge returns stable mock contract fields', async () => {
  const charge = await payments.charge({ amount: 10, currency: 'USD', sourceCurrency: 'USD', country: 'US', userId: 7, description: 'Test' });
  expect(charge).toEqual(expect.objectContaining({
    ref: expect.stringMatching(/^mock_\d+_[a-f0-9]+$/),
    status: 'paid',
    amountBaseMYR: 45,
    platformFeeMYR: 2.7,
    amountCharged: 10,
    currency: 'USD',
    route: 'global',
    userId: '7',
    description: 'Test',
  }));
});

test('the explicit fail flag also fails a charge', async () => {
  const charge = await payments.charge({ amount: 5, currency: 'MYR', fail: true });
  expect(charge.status).toBe('failed');
});

test('purchase quote preview uses the shared quote helper', async () => {
  const quote = await purchases.quote({ amount: 10, currency: 'USD', country: 'MY' });
  expect(quote.amountBaseMYR).toBe(10);
  expect(quote.amountCharged).toBeLessThan(10);
  expect(quote.currency).toBe('USD');
  expect(quote.route).toBe('local-my');
});

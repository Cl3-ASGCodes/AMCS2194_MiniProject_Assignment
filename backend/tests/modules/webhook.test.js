jest.mock('../../src/services/stripe', () => ({ constructWebhookEvent: jest.fn() }));
jest.mock('../../src/services/stripeEnabled', () => ({ enabled: jest.fn(() => true) }));
jest.mock('../../src/services/events', () => ({ emit: jest.fn() }));
jest.mock('../../src/services/cache', () => ({ redis: { set: jest.fn() } }));

const express = require('express');
const request = require('supertest');
const stripe = require('../../src/services/stripe');
const events = require('../../src/services/events');
const { redis } = require('../../src/services/cache');

const app = express();
app.use('/api/v1/payments/webhook', require('../../src/modules/payments/webhook'));

describe('Stripe webhook', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    stripe.constructWebhookEvent.mockReturnValue({
      id: 'evt_test',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_test' } },
    });
  });

  test('verified events are emitted once and duplicates are ignored', async () => {
    redis.set.mockResolvedValueOnce('OK').mockResolvedValueOnce(null);
    const payload = { id: 'evt_test', type: 'checkout.session.completed' };

    const first = await request(app).post('/api/v1/payments/webhook').set('Stripe-Signature', 'test').send(payload);
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ received: true });
    expect(events.emit).toHaveBeenCalledWith('stripe.checkout.session.completed', { id: 'cs_test' }, expect.objectContaining({ id: 'evt_test' }));

    const duplicate = await request(app).post('/api/v1/payments/webhook').set('Stripe-Signature', 'test').send(payload);
    expect(duplicate.status).toBe(200);
    expect(duplicate.body).toEqual({ received: true, duplicate: true });
    expect(events.emit).toHaveBeenCalledTimes(1);
  });

  test('invalid signatures return 400', async () => {
    stripe.constructWebhookEvent.mockImplementation(() => { throw new Error('bad'); });
    const r = await request(app).post('/api/v1/payments/webhook').set('Stripe-Signature', 'bad').send({});
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('BAD_SIGNATURE');
    expect(events.emit).not.toHaveBeenCalled();
  });
});

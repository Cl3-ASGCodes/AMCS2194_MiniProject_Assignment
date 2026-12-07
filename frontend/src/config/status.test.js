import { statusLabel, statusTone } from './status';

const t = (key) => key;

describe('status metadata', () => {
  it('labels statuses with the domain translation keys', () => {
    expect(statusLabel(t, 'user', 'active')).toBe('admin.statusActive');
    expect(statusLabel(t, 'ad', 'paused')).toBe('admin.paused');
    expect(statusLabel(t, 'subscription', 'past_due')).toBe('subscriptions.pastDue');
    expect(statusLabel(t, 'payment', 'paid')).toBe('purchases.paid');
    expect(statusLabel(t, 'checkoutPayment', 'paid')).toBe('ux.statusPaid');
    expect(statusLabel(t, 'report', 'open')).toBe('moderation.status.open');
  });

  it('falls back without changing caller-visible values', () => {
    expect(statusLabel(t, 'creatorSubscription', 'active', 'active')).toBe('active');
    expect(statusLabel(t, 'payment', 'pending')).toBe('ux.statusPending');
    expect(statusLabel(t, 'unknown', 'queued', 'queued')).toBe('queued');
  });

  it('reads tones from the shared domain maps', () => {
    expect(statusTone('user', 'banned')).toBe('error');
    expect(statusTone('ad', 'ended')).toBe('info');
    expect(statusTone('post', 'hidden')).toBe('warning');
    expect(statusTone('user', 'unknown')).toBe('neutral');
  });
});

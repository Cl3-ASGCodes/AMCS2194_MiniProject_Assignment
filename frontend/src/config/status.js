import { translatedLabel } from '../components/ui/format';

export const STATUS_VALUES = {
  user: ['active', 'suspended', 'banned'],
  userFilter: ['active', 'suspended', 'banned', 'pending', 'deleted'],
  ad: ['draft', 'active', 'paused', 'ended'],
  subscriptionFilter: ['', 'active', 'cancelled', 'expired', 'past_due'],
  reportFilter: ['', 'open', 'reviewing', 'resolved', 'dismissed'],
};

export const STATUS_META = {
  user: {
    keys: {
      pending: 'admin.statusPending',
      active: 'admin.statusActive',
      suspended: 'admin.statusSuspended',
      banned: 'admin.statusBanned',
      deleted: 'admin.statusDeleted',
    },
    tones: {
      pending: 'neutral',
      active: 'success',
      suspended: 'warning',
      banned: 'error',
      deleted: 'neutral',
    },
    fallbackKey: 'common.status',
    raw: true,
  },
  ad: {
    keys: {
      draft: 'admin.draft',
      active: 'admin.statusActive',
      paused: 'admin.paused',
      ended: 'admin.ended',
    },
    tones: {
      draft: 'neutral',
      active: 'success',
      paused: 'warning',
      ended: 'info',
    },
    fallbackKey: 'common.status',
    raw: true,
  },
  subscription: {
    keys: {
      active: 'subscriptions.active',
      cancelled: 'subscriptions.cancelled',
      expired: 'subscriptions.expired',
      past_due: 'subscriptions.pastDue',
      inactive: 'ux.statusInactive',
      pending: 'ux.statusPending',
    },
    tones: {
      active: 'success',
      cancelled: 'neutral',
      expired: 'warning',
      past_due: 'error',
    },
    raw: true,
  },
  creatorSubscription: {
    keys: {
      active: 'subscriptions.active',
      cancelled: 'subscriptions.cancelled',
      expired: 'subscriptions.expired',
      past_due: 'subscriptions.pastDue',
    },
    tones: {
      active: 'success',
      cancelled: 'neutral',
      expired: 'warning',
      past_due: 'error',
    },
    translated: true,
  },
  payment: {
    keys: {
      paid: 'purchases.paid',
      failed: 'purchases.failed',
    },
    tones: {
      paid: 'success',
      failed: 'error',
      pending: 'warning',
    },
    fallbackKey: 'ux.statusPending',
    raw: true,
  },
  checkoutPayment: {
    keys: {
      paid: 'ux.statusPaid',
      failed: 'ux.statusFailed',
    },
    tones: {
      paid: 'success',
      failed: 'error',
      pending: 'warning',
    },
    fallbackKey: 'ux.statusPending',
    raw: true,
  },
  report: {
    keyPrefix: 'moderation.status.',
    tones: {
      open: 'warning',
      reviewing: 'info',
      resolved: 'success',
      dismissed: 'neutral',
    },
    raw: true,
  },
  post: {
    keyPrefix: 'forum.postStatus.',
    tones: {
      visible: 'success',
      hidden: 'warning',
      removed: 'error',
    },
    raw: true,
  },
};

export function statusLabel(t, domain, value, fallback = value) {
  const meta = STATUS_META[domain] || {};
  const key = meta.keys?.[value];
  if (key) return meta.translated ? translatedLabel(t, key, fallback) : t(key);
  if (meta.keyPrefix && value !== '' && value !== undefined && value !== null) {
    return t(`${meta.keyPrefix}${value}`);
  }
  if (meta.fallbackKey) return t(meta.fallbackKey);
  return fallback;
}

export function statusTone(domain, value, fallback = 'neutral') {
  return STATUS_META[domain]?.tones?.[value] || fallback;
}

export const formatMoney = (value, currency = 'MYR', language = 'en') => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return String(value ?? '');
  try {
    return new Intl.NumberFormat(language, {
      style: 'currency',
      currency,
      maximumFractionDigits: currency === 'JPY' ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(currency === 'JPY' ? 0 : 2)} ${currency}`;
  }
};

export const formatDate = (value, language = 'en') => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

export const formatNumber = (value, language = 'en', options = {}) => {
  const numeric = Number(value ?? 0);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  try {
    return new Intl.NumberFormat(language, options).format(safe);
  } catch {
    return String(safe);
  }
};

export const formatPercent = (value, digits = 2) => {
  const numeric = Number(value ?? 0);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  return `${safe.toFixed(digits)}%`;
};

export const translatedLabel = (t, path, fallback) => {
  if (typeof t !== 'function') return fallback;
  try {
    const translated = t(path);
    return translated === path ? fallback : translated;
  } catch {
    return fallback;
  }
};

const ITEM_TYPE_LABEL_PATHS = {
  commission: 'items.commission',
  skin: 'items.skin',
  tip: 'items.tipType',
  other: 'items.other',
};

export const itemTypeLabel = (t, value) => {
  const type = String(value ?? '').trim().toLowerCase() || 'other';
  const label = translatedLabel(t, ITEM_TYPE_LABEL_PATHS[type] || ITEM_TYPE_LABEL_PATHS.other, type);
  return String(label || type || 'other');
};

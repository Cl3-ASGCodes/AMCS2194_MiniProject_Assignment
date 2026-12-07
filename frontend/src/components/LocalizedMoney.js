import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../api/client';
import { purchases } from '../api/modules';
import useDebouncedValue from '../hooks/useDebouncedValue';
import { Money } from './ui';

const CACHE_TTL = 60_000;
const quoteCache = new Map();
const inFlight = new Map();

const quoteKey = (params) => JSON.stringify([
  params.amount,
  params.sourceCurrency,
  params.currency,
  params.country || '',
]);

export const clearQuoteCache = () => {
  quoteCache.clear();
  inFlight.clear();
};

const requestQuote = (params) => {
  const key = quoteKey(params);
  const cached = quoteCache.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL) return Promise.resolve(cached.value);
  if (inFlight.has(key)) return inFlight.get(key);

  const pending = purchases.quote(params)
    .then((payload) => {
      const value = payload?.data !== undefined ? payload.data : payload;
      quoteCache.set(key, { at: Date.now(), value });
      return value;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, pending);
  return pending;
};

export default function LocalizedMoney({ value, currency = 'MYR', country = '', sourceCurrency = 'MYR' }) {
  const { t } = useTranslation();
  const amount = Number(value);
  const debouncedAmount = useDebouncedValue(amount, 200);
  const debouncedCurrency = useDebouncedValue(currency, 200);
  const debouncedCountry = useDebouncedValue(country, 200);
  const [quote, setQuote] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const shouldQuote = Number.isFinite(debouncedAmount) && debouncedAmount > 0 && debouncedCurrency !== sourceCurrency;

  useEffect(() => {
    if (!shouldQuote) return undefined;
    let active = true;
    const params = {
      amount: debouncedAmount,
      sourceCurrency,
      currency: debouncedCurrency,
      ...(debouncedCountry ? { country: debouncedCountry } : {}),
    };
    setQuote(null);
    setLoading(true);
    setError('');
    requestQuote(params)
      .then((value) => {
        if (active) setQuote(value);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [debouncedAmount, debouncedCountry, debouncedCurrency, shouldQuote, sourceCurrency]);

  if (!Number.isFinite(amount)) return null;
  if (!shouldQuote) return <Money value={amount} currency={sourceCurrency} />;

  return (
    <span className="localized-money">
      {quote ? <Money value={quote.amountCharged} currency={quote.currency} /> : <Money value={amount} currency={sourceCurrency} />}
      <small className="muted localized-money-note">
        {quote ? t('ux.localizedPrice') : loading ? t('checkout.previewLoading') : error || t('ux.localizedUnavailable')}
      </small>
    </span>
  );
}

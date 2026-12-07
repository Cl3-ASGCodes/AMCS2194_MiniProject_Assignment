import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { CURRENCIES } from '../config/currency';

const STORAGE_KEY = 'acg:currency';
const CurrencyContext = createContext(null);

function readStoredCurrency() {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return CURRENCIES.includes(value) ? value : 'MYR';
  } catch {
    return 'MYR';
  }
}

export function CurrencyProvider({ children }) {
  const [currency, setCurrencyState] = useState(readStoredCurrency);

  const setCurrency = useCallback((next) => {
    if (!CURRENCIES.includes(next)) return;
    setCurrencyState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch (error) {
      void error;
    }
  }, []);

  const value = useMemo(() => ({ currency, setCurrency }), [currency, setCurrency]);

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  const context = useContext(CurrencyContext);
  const [fallback, setFallback] = useState('MYR');

  const setFallbackCurrency = useCallback((next) => {
    if (CURRENCIES.includes(next)) setFallback(next);
  }, []);

  if (context) return context;
  return { currency: fallback, setCurrency: setFallbackCurrency };
}

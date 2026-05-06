import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '@/app/api/client';
import { type CurrencyCode, formatCurrencyAmount, parseCurrency } from '@/app/currency';

type CurrencyContextValue = {
  currency: CurrencyCode;
  formatCurrency: (amount: number, options?: { maximumFractionDigits?: number; minimumFractionDigits?: number }) => string;
  refresh: () => Promise<void>;
};

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [currency, setCurrency] = useState<CurrencyCode>('USD');

  const refresh = useCallback(async () => {
    try {
      const m = await api<{ currency?: string }>('/me');
      setCurrency(parseCurrency(m.currency));
    } catch {
      setCurrency('USD');
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const value = useMemo<CurrencyContextValue>(
    () => ({
      currency,
      formatCurrency: (amount, options) => formatCurrencyAmount(amount, currency, options),
      refresh,
    }),
    [currency, refresh],
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error('useCurrency must be used within CurrencyProvider');
  return ctx;
}

export const CURRENCY_CODES = ['USD', 'INR', 'EUR'] as const;
export type CurrencyCode = (typeof CURRENCY_CODES)[number];

export const CURRENCY_LABELS: Record<CurrencyCode, string> = {
  USD: 'USD — US Dollar',
  INR: 'INR — Indian Rupee',
  EUR: 'EUR — Euro',
};

export function parseCurrency(value: unknown): CurrencyCode {
  if (value === 'INR' || value === 'EUR' || value === 'USD') return value;
  return 'USD';
}

export function formatCurrencyAmount(
  amount: number,
  currency: CurrencyCode,
  options?: { maximumFractionDigits?: number; minimumFractionDigits?: number },
) {
  const max = options?.maximumFractionDigits ?? 2;
  const min = options?.minimumFractionDigits;
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    maximumFractionDigits: max,
    ...(min !== undefined ? { minimumFractionDigits: min } : {}),
  }).format(amount);
}

/** Symbol or short code for labels (e.g. next to amount inputs). */
export function getCurrencySymbol(currency: CurrencyCode): string {
  const parts = new Intl.NumberFormat(undefined, { style: 'currency', currency }).formatToParts(0);
  const sym = parts.find((p) => p.type === 'currency');
  return sym?.value ?? currency;
}

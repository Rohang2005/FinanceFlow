/** Stored amounts in the app are USD; this is the user's display preference. */
export type CurrencyCode = 'USD' | 'INR' | 'EUR';

export const CURRENCY_OPTIONS: { value: CurrencyCode; label: string }[] = [
  { value: 'USD', label: 'USD — US Dollar ($)' },
  { value: 'INR', label: 'INR — Indian Rupee (₹)' },
  { value: 'EUR', label: 'EUR — Euro (€)' },
];

export function defaultCurrency(): CurrencyCode {
  return 'USD';
}

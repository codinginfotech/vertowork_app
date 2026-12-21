/** Symbol for a currency code. A job without a currency is INR, as on the server. */
export function getCurrencySymbol(currencyCode?: string): string {
  if (!currencyCode) return '₹';
  const c = currencyCode.toUpperCase();
  switch (c) {
    case 'USD':
      return '$';
    case 'GBP':
      return '£';
    case 'EUR':
      return '€';
    case 'INR':
      return '₹';
    default:
      return currencyCode;
  }
}

/** A job budget with its symbol, e.g. "₹15,000". */
export function formatBudget(
  budget: number | string | undefined | null,
  currencyCode?: string,
): string {
  if (budget == null || budget === '') return 'Not specified';
  const symbol = getCurrencySymbol(currencyCode);
  const n = Number(budget);
  return `${symbol}${isNaN(n) ? budget : n.toLocaleString()}`;
}

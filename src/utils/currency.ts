/**
 * Ported verbatim from the website's src/utils/currency.ts so the app renders
 * budgets with the same symbol the web UI shows.
 */
export function getCurrencySymbol(currencyCode?: string): string {
  if (!currencyCode) return '$';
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

/**
 * Mirrors formatBudget() in the website's freelancer OverviewSection, including
 * its 'GBP' fallback when a job carries no currency.
 */
export function formatBudget(
  budget: number | string | undefined | null,
  currencyCode?: string,
): string {
  if (budget == null || budget === '') return 'Not specified';
  const symbol = getCurrencySymbol(currencyCode || 'GBP');
  const n = Number(budget);
  return `${symbol}${isNaN(n) ? budget : n.toLocaleString()}`;
}

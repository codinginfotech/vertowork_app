import { Platform } from 'react-native';

/**
 * Turns the errors the app sees into text that can be shown to the user.
 */

/**
 * The server is shared with the website, where plans and bids are sold, so some
 * of its messages end in "Upgrade to Plus…" or "Buy more Bids…". Google Play does
 * not allow the app to steer people to that, so those sentences are dropped.
 */
export function withoutSalesPrompt(message: string): string {
  const kept = message
    .split(/(?<=[.!?])\s+/)
    .filter(sentence => !/^(please )?(upgrade (to|your)|buy more)\b/i.test(sentence.trim()))
    .join(' ')
    .trim();
  return kept || "This isn't included in your current plan.";
}

/**
 * axiosInstance rejects with `{ status, message, data }`, where `message` is
 * already the server's own `message`/`error` text. Older code read
 * `err.response.data`, which axiosInstance never sets, so the server's reason
 * was lost and only a generic fallback was ever shown.
 */
export function apiErrorMessage(err: any, fallback: string): string {
  const data = err?.data ?? err?.response?.data;
  const fromServer = data?.message || data?.error;
  if (typeof fromServer === 'string' && fromServer.trim()) return withoutSalesPrompt(fromServer);
  // `message` holds axios' own text ("Network Error", "timeout of …") when the
  // server never answered; only show it when there was no HTTP status.
  if (!err?.status && typeof err?.message === 'string' && err.message.trim()) {
    return err.message === 'Network Error'
      ? 'No internet connection. Please check your network and try again.'
      : err.message;
  }
  return fallback;
}

export const PAYMENT_CANCELLED_MESSAGE = 'Payment was cancelled. No money was taken.';

// Razorpay SDK error codes differ by platform:
// Android: PAYMENT_CANCELED = 0, NETWORK_ERROR = 2. iOS: NETWORK_ERROR = 0, PAYMENT_CANCELLED = 2.
// On Android a declined/closed payment also arrives as code 0 with a JSON description,
// so code 0 is decided from that JSON below rather than assumed to be a cancel.
const rzpNetworkCode = () => (Platform.OS === 'ios' ? 0 : 2);
const rzpCancelCodeIOS = 2;
export const PAYMENT_NETWORK_MESSAGE = 'Network problem during payment. Please check your connection and try again.';

/**
 * react-native-razorpay rejects with `{ code, description }`, where
 * `description` is often a JSON string such as
 * `{"error":{"code":"BAD_REQUEST_ERROR","description":"undefined","source":"customer",...}}`
 * (seen when the user closes the checkout). Never show that raw text.
 */
export function razorpayErrorMessage(err: any, fallback = 'Payment could not be completed. Please try again.'): string {
  if (!err) return fallback;
  if (Platform.OS === 'ios' && err.code === rzpCancelCodeIOS) return PAYMENT_CANCELLED_MESSAGE;
  if (err.code === rzpNetworkCode()) return PAYMENT_NETWORK_MESSAGE;

  let description: any = err.description;
  let reason: string | undefined;
  let source: string | undefined;

  if (typeof description === 'string' && description.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(description);
      const inner = parsed?.error ?? parsed;
      description = inner?.description;
      reason = inner?.reason;
      source = inner?.source;
    } catch {
      description = undefined;
    }
  }

  const usable =
    typeof description === 'string' &&
    description.trim() &&
    description.trim() !== 'undefined' &&
    description.trim() !== 'null';

  if (/cancel/i.test(String(reason || '')) || (!usable && source === 'customer')) {
    return PAYMENT_CANCELLED_MESSAGE;
  }
  if (usable) return description.trim();

  // Not a Razorpay checkout error (e.g. the order API call failed first).
  if (err.code === undefined && (err.status !== undefined || err.data !== undefined || err.message)) {
    return apiErrorMessage(err, fallback);
  }
  return fallback;
}

/**
 * Turns the errors the app sees into text that can be shown to the user.
 */

/**
 * axiosInstance rejects with `{ status, message, data }`, where `message` is
 * already the server's own `message`/`error` text. Older code read
 * `err.response.data`, which axiosInstance never sets, so the server's reason
 * was lost and only a generic fallback was ever shown.
 */
export function apiErrorMessage(err: any, fallback: string): string {
  const data = err?.data ?? err?.response?.data;
  const fromServer = data?.message || data?.error;
  if (typeof fromServer === 'string' && fromServer.trim()) return fromServer;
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

// react-native-razorpay error codes (Android/iOS SDK).
const RZP_PAYMENT_CANCELLED = 2;

/**
 * react-native-razorpay rejects with `{ code, description }`, where
 * `description` is often a JSON string such as
 * `{"error":{"code":"BAD_REQUEST_ERROR","description":"undefined","source":"customer",...}}`
 * (seen when the user closes the checkout). Never show that raw text.
 */
export function razorpayErrorMessage(err: any, fallback = 'Payment could not be completed. Please try again.'): string {
  if (!err) return fallback;
  if (err.code === RZP_PAYMENT_CANCELLED) return PAYMENT_CANCELLED_MESSAGE;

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

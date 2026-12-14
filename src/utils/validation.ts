/**
 * Form checks shared by several screens, kept in step with the website and
 * the backend so the app accepts and refuses the same input.
 */

/** Optional phone: 7-15 digits, with a leading + and spaces/dashes allowed. */
export function isValidPhone(value: string): boolean {
  const v = value.trim();
  if (!/^\+?[\d\s-]+$/.test(v)) return false;
  const digits = v.replace(/\D/g, '').length;
  return digits >= 7 && digits <= 15;
}

export const INVALID_PHONE_MESSAGE = 'Please enter a valid phone number.';

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export const INVALID_EMAIL_MESSAGE = 'Please enter a valid email address.';

/** An absolute http(s) URL with a dotted host, e.g. https://example.com/a.png */
export function isValidHttpUrl(value: string): boolean {
  return /^https?:\/\/[^\s/$.?#][^\s]*\.[^\s]+$/i.test(value.trim());
}

/**
 * Website sign-up rule: 8+ characters with an uppercase letter, a lowercase
 * letter, a digit and a special character (anything not a letter or digit).
 * Only sign-up enforces it: existing shorter passwords must still sign in.
 */
export function isStrongPassword(value: string): boolean {
  return (
    value.length >= 8 &&
    /[A-Z]/.test(value) &&
    /[a-z]/.test(value) &&
    /\d/.test(value) &&
    /[^A-Za-z0-9]/.test(value)
  );
}

export const WEAK_PASSWORD_MESSAGE =
  'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.';

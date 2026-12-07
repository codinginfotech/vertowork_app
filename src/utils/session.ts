/**
 * Session helpers shared by the API client and the login store (kept here so
 * neither has to import the other).
 */
import { Alert } from 'react-native';

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Minimal base64url decoder — avoids depending on atob/Buffer being present. */
function base64UrlDecode(input: string): string {
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  let bits = 0;
  let acc = 0;
  let out = '';
  for (const ch of b64) {
    const idx = B64_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    acc = (acc << 6) | idx;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out += String.fromCharCode((acc >> bits) & 0xff);
    }
  }
  return out;
}

/**
 * Decode a JWT payload without verifying it (we only need `exp` to decide
 * whether a local session is worth keeping — the server still validates).
 * Returns true only when we can prove the token is expired.
 */
export function isTokenExpired(token: string | null | undefined): boolean {
  if (!token) return true;
  try {
    const payload = token.split('.')[1];
    if (!payload) return false;
    const decoded = JSON.parse(base64UrlDecode(payload));
    if (typeof decoded?.exp !== 'number') return false;
    return decoded.exp * 1000 <= Date.now();
  } catch {
    // Can't parse it — don't destroy a session on a guess.
    return false;
  }
}

let notified = false;

/** Tells the user once why they are back on the welcome screen. */
export function notifySessionExpired() {
  if (notified) return;
  notified = true;
  Alert.alert('Session expired', 'Your session has expired. Please sign in again.', [
    { text: 'OK', onPress: () => (notified = false) },
  ]);
}

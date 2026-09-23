/**
 * VertoWork Mobile — Firebase Authentication
 *
 * Firebase proves who the user is (Google or email/password); the backend's
 * /api/auth/firebase route exchanges the Firebase ID token for the usual
 * VertoWork API token + user, which goes into authStore exactly like before.
 */
import {
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
  reload,
  getIdToken,
} from '@react-native-firebase/auth';
import type {User as FirebaseUser} from '@react-native-firebase/auth';
import {GoogleSignin, statusCodes} from '@react-native-google-signin/google-signin';
import axiosInstance from '../api/axiosInstance';
import {useAuthStore, HireHubUser} from '../store/authStore';
import {GOOGLE_WEB_CLIENT_ID} from '../config/env';

export type SignupRole = 'freelancer' | 'client';

/** Outcome of an exchange with the backend. */
export type AuthResult =
  | {status: 'signed_in'}
  | {status: 'needs_role'}
  | {status: 'needs_verification'; email: string}
  | {status: 'cancelled'};

let googleConfigured = false;
function configureGoogle() {
  if (googleConfigured) return;
  GoogleSignin.configure({webClientId: GOOGLE_WEB_CLIENT_ID});
  googleConfigured = true;
}

const FIREBASE_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Invalid email or password.',
  'auth/wrong-password': 'Invalid email or password.',
  'auth/user-not-found': 'Invalid email or password.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/email-already-in-use': 'An account with this email already exists. Please sign in instead.',
  'auth/weak-password': 'Password must be at least 6 characters.',
  'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
  'auth/user-disabled': 'This account has been disabled. Please contact support.',
  BLOCKED: 'Your account has been blocked. Please contact support.',
  INVALID_TOKEN: 'Your sign-in expired. Please try again.',
};

/** Human message for a Firebase, Google or backend error. */
export function authErrorMessage(err: any, fallback = 'Something went wrong. Please try again.') {
  return (
    FIREBASE_MESSAGES[err?.code] ||
    FIREBASE_MESSAGES[err?.data?.code] ||
    err?.data?.message ||
    (typeof err?.message === 'string' && !err.message.startsWith('[') ? err.message : '') ||
    fallback
  );
}

/**
 * Send the current Firebase user's ID token to the backend. On success the
 * VertoWork token + user are stored and the navigator switches to the app.
 */
async function exchange(
  user: FirebaseUser,
  extra: {role?: SignupRole; name?: string; register?: boolean} = {},
): Promise<AuthResult> {
  const idToken = await getIdToken(user, true);
  const res = await axiosInstance.post('/api/auth/firebase', {idToken, ...extra});
  const data = res.data || {};

  if (data.requiresVerification) return {status: 'needs_verification', email: user.email || ''};
  if (data.needsRole) return {status: 'needs_role'};
  if (!data.token || !data.user) throw new Error('Server response is missing authentication data.');

  await useAuthStore.getState().setAuth(data.token, data.user as HireHubUser);
  return {status: 'signed_in'};
}

// ── Google ──────────────────────────────────────────────────────────────────

export async function signInWithGoogle(role?: SignupRole): Promise<AuthResult> {
  configureGoogle();
  try {
    await GoogleSignin.hasPlayServices({showPlayServicesUpdateDialog: true});
    const response = await GoogleSignin.signIn();
    if (response.type !== 'success') return {status: 'cancelled'};
    const googleIdToken = response.data.idToken;
    if (!googleIdToken) throw new Error('Google Sign-In did not return an ID token.');

    const {user} = await signInWithCredential(getAuth(), GoogleAuthProvider.credential(googleIdToken));
    return exchange(user, {role});
  } catch (err: any) {
    if (err?.code === statusCodes.SIGN_IN_CANCELLED || err?.code === statusCodes.IN_PROGRESS) {
      return {status: 'cancelled'};
    }
    if (err?.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      throw new Error('Google Play Services is not available on this device.');
    }
    throw err;
  }
}

/** New Google users have no role yet — call this after asking them. */
export async function completeWithRole(role: SignupRole): Promise<AuthResult> {
  const user = getAuth().currentUser;
  if (!user) throw new Error('Your sign-in expired. Please try again.');
  return exchange(user, {role});
}

// ── Email / password ────────────────────────────────────────────────────────

const BAD_CREDENTIAL = [
  'auth/invalid-credential',
  'auth/user-not-found',
  'auth/wrong-password',
  'auth/invalid-login-credentials',
];

/**
 * Accounts created before Firebase don't exist in Firebase yet: on a
 * credential error the server checks the old password, migrates the account,
 * and we retry once.
 */
export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  const auth = getAuth();
  let user: FirebaseUser;
  try {
    ({user} = await signInWithEmailAndPassword(auth, email, password));
  } catch (err: any) {
    if (!BAD_CREDENTIAL.includes(err?.code)) throw err;
    try {
      await axiosInstance.post('/api/auth/firebase/migrate', {email, password});
    } catch (migrateErr: any) {
      throw migrateErr?.data?.code === 'BLOCKED' ? migrateErr : err;
    }
    ({user} = await signInWithEmailAndPassword(auth, email, password));
  }

  if (!user.emailVerified) {
    await sendEmailVerification(user).catch(() => {});
    return {status: 'needs_verification', email: user.email || email};
  }
  return exchange(user);
}

export async function signUpWithEmail(params: {
  name: string;
  email: string;
  password: string;
  role: SignupRole;
}): Promise<AuthResult> {
  const {user} = await createUserWithEmailAndPassword(getAuth(), params.email, params.password);
  await updateProfile(user, {displayName: params.name});
  // Records the name + role now; the session starts once the email is verified.
  await exchange(user, {role: params.role, name: params.name, register: true});
  await sendEmailVerification(user);
  return {status: 'needs_verification', email: params.email};
}

export async function resendVerificationEmail() {
  const user = getAuth().currentUser;
  if (!user) throw new Error('Please sign in again.');
  await sendEmailVerification(user);
}

/** After the user taps the link in their inbox. */
export async function continueAfterVerification(): Promise<AuthResult | {status: 'not_verified'}> {
  const user = getAuth().currentUser;
  if (!user) throw new Error('Please sign in again.');
  await reload(user);
  const fresh = getAuth().currentUser;
  if (!fresh?.emailVerified) return {status: 'not_verified'};
  return exchange(fresh);
}

export async function sendPasswordReset(email: string) {
  // Lets accounts from before Firebase receive the reset email too.
  await axiosInstance.post('/api/auth/firebase/prepare-reset', {email}).catch(() => {});
  try {
    await sendPasswordResetEmail(getAuth(), email);
  } catch (err: any) {
    // Don't reveal whether the email is registered.
    if (err?.code !== 'auth/user-not-found') throw err;
  }
}

/** Sign out of Firebase and Google (the VertoWork token is cleared by authStore). */
export async function firebaseSignOut() {
  try {
    if (getAuth().currentUser) await signOut(getAuth());
  } catch {}
  try {
    configureGoogle();
    await GoogleSignin.signOut();
  } catch {}
}

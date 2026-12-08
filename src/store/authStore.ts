import {create} from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {isTokenExpired, notifySessionExpired} from '../utils/session';
import {queryClient} from '../api/queryClient';

export type UserRole = 'freelancer' | 'client' | 'admin';

export interface HireHubUser {
  id: string;
  name: string;
  email: string;
  /** The current mode ("freelancer" | "client"). The account switch changes it. */
  role: UserRole;
  /** The account signed up as; a switch never changes it (website: session.user.accountRole). */
  accountRole?: 'freelancer' | 'client';
  isVerified?: boolean;
  avatar?: string;
}

/** The agency this session works for (agency mode = freelancer role + agency). */
export interface ActiveAgency {
  _id: string;
  name: string;
  slug: string;
  logo: string | null;
}

/** An extra client account (business page) the client side is working in. */
export interface ActiveBusinessPage {
  _id: string;
  name: string;
}

interface AuthState {
  // State
  token: string | null;
  user: HireHubUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isHydrated: boolean;
  /** Agency mode, or null. Set only by applyAccountSwitch. */
  agency: ActiveAgency | null;
  /** Client account in use on the client side; null = the default Client account. */
  businessPage: ActiveBusinessPage | null;

  // Actions
  setAuth: (token: string, user: HireHubUser) => Promise<void>;
  /** After POST /api/auth/mobile/switch-account: the new token, mode and workspace. */
  applyAccountSwitch: (
    token: string,
    role: 'freelancer' | 'client',
    agency: ActiveAgency | null,
    businessPage: ActiveBusinessPage | null,
  ) => Promise<void>;
  setBusinessPage: (page: ActiveBusinessPage | null) => Promise<void>;
  setAgency: (agency: ActiveAgency | null) => Promise<void>;
  clearAuth: () => Promise<void>;
  hydrateFromStorage: () => Promise<void>;
  setLoading: (loading: boolean) => void;
  updateUser: (updates: Partial<HireHubUser>) => void;
}

const TOKEN_KEY = 'hirehub_token';
const USER_KEY = 'hirehub_user';
const MODE_KEY = 'vertowork_account_mode';

const accountRoleOf = (user: any): 'freelancer' | 'client' | undefined => {
  const r = user?.accountRole ?? user?.role;
  return r === 'freelancer' || r === 'client' ? r : undefined;
};

const saveMode = (agency: ActiveAgency | null, businessPage: ActiveBusinessPage | null) =>
  AsyncStorage.setItem(MODE_KEY, JSON.stringify({agency, businessPage})).catch(err =>
    console.warn('[authStore] Failed to persist account mode:', err),
  );

export const useAuthStore = create<AuthState>((set, get) => ({
  // Initial state
  token: null,
  user: null,
  isAuthenticated: false,
  isLoading: false,
  isHydrated: false,
  agency: null,
  businessPage: null,

  setAuth: async (token: string, user: HireHubUser) => {
    if (!token || !user) {
      if (__DEV__) console.warn('[authStore] setAuth called without a token or user');
      set({ token: token || null, user: user || null, isAuthenticated: !!(token && user) });
      return;
    }
    // Every sign-in starts in the account signed up as, like the website.
    const normalizedUser = {
      ...user,
      id: user.id || (user as any)._id || '',
      accountRole: accountRoleOf(user),
    };
    try {
      await AsyncStorage.setItem(TOKEN_KEY, token);
      await AsyncStorage.setItem(USER_KEY, JSON.stringify(normalizedUser));
      await AsyncStorage.removeItem(MODE_KEY);
      set({token, user: normalizedUser, isAuthenticated: true, agency: null, businessPage: null});
    } catch (err) {
      console.error('[authStore] Failed to persist auth:', err);
    }
  },

  applyAccountSwitch: async (token, role, agency, businessPage) => {
    const current = get().user;
    if (!current) return;
    const user = {...current, role, accountRole: accountRoleOf(current)};
    const nextAgency = role === 'freelancer' ? agency : null;
    const nextPage = role === 'client' ? businessPage : null;
    await AsyncStorage.setItem(TOKEN_KEY, token);
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
    await saveMode(nextAgency, nextPage);
    set({token, user, agency: nextAgency, businessPage: nextPage});
  },

  setBusinessPage: async page => {
    await saveMode(get().agency, page);
    set({businessPage: page});
  },

  setAgency: async agency => {
    await saveMode(agency, get().businessPage);
    set({agency});
  },

  // ─── Clear auth and remove from AsyncStorage ───
  clearAuth: async () => {
    // Also end the Firebase + Google sessions so the next login can pick a
    // different account. Lazy require: firebaseAuth imports this store.
    require('../services/firebaseAuth')
      .firebaseSignOut()
      .catch(() => {});
    try {
      await AsyncStorage.removeItem(TOKEN_KEY);
      await AsyncStorage.removeItem(USER_KEY);
      await AsyncStorage.removeItem(MODE_KEY);
    } catch (err) {
      console.error('[authStore] Failed to clear auth:', err);
    }
    set({token: null, user: null, isAuthenticated: false, agency: null, businessPage: null});
    // Drop the signed-out account's cached data so the next account never sees it.
    queryClient.clear();
    // ...and its unread badges. Lazy require: chatStore must not load with this store.
    require('./chatStore').useChatStore.setState({unreadCounts: {}, totalUnread: 0});
  },

  // ─── Restore auth from AsyncStorage on app launch ───
  hydrateFromStorage: async () => {
    set({isLoading: true});
    try {
      const token = await AsyncStorage.getItem(TOKEN_KEY);

      // ── Guard: discard stale mock tokens from old Google Sign-In ──
      // Real tokens are JWTs from the Express backend. Mock tokens start
      // with 'mock_' and had a hardcoded role='freelancer', causing wrong routing.
      if (token && token.startsWith('mock_')) {
        console.warn('[authStore] Stale mock token detected — clearing session. User must re-login.');
        await AsyncStorage.removeItem(TOKEN_KEY);
        await AsyncStorage.removeItem(USER_KEY);
        return; // isHydrated set in finally block below
      }

      const userStr = await AsyncStorage.getItem(USER_KEY);

      // An expired session at launch: back to Welcome with a message (no failed calls first).

      if (token && userStr && isTokenExpired(token)) {

        await AsyncStorage.removeItem(TOKEN_KEY);

        await AsyncStorage.removeItem(USER_KEY);

        await AsyncStorage.removeItem(MODE_KEY);

        set({token: null, user: null, isAuthenticated: false, agency: null, businessPage: null});

        notifySessionExpired();

        return; // isHydrated is set in the finally block

      }


      if (token && userStr) {
        let user: HireHubUser = JSON.parse(userStr);
        user = {
          ...user,
          id: user.id || (user as any)._id || '',
          // Sessions from before the account switch: the role then was the sign-up role.
          accountRole: accountRoleOf(user),
        };
        let mode: any = null;
        try {
          mode = JSON.parse((await AsyncStorage.getItem(MODE_KEY)) || 'null');
        } catch (_) {}
        set({
          token,
          user,
          isAuthenticated: true,
          agency: user.role === 'freelancer' ? mode?.agency ?? null : null,
          businessPage: user.role === 'client' ? mode?.businessPage ?? null : null,
        });
        if (__DEV__) console.log('[authStore] Session restored');
      } else {
        // Token or user missing — ensure storage is fully cleared to avoid partial state
        if (!token && userStr) {
          console.warn('[authStore] User data without token found — clearing stale user data.');
          await AsyncStorage.removeItem(USER_KEY);
        }
        set({token: null, user: null, isAuthenticated: false});
      }
    } catch (err) {
      console.warn('[authStore] Failed to hydrate from storage:', err);
    } finally {
      set({isLoading: false, isHydrated: true});
    }
  },

  setLoading: (loading: boolean) => set({isLoading: loading}),

  updateUser: (updates: Partial<HireHubUser>) => {
    const current = get().user;
    if (current) {
      const updated = {...current, ...updates};
      updated.id = updated.id || (updated as any)._id || '';
      set({user: updated});
      AsyncStorage.setItem(USER_KEY, JSON.stringify(updated)).catch(err =>
        console.warn('[authStore] Failed to persist user update:', err),
      );
    }
  },
}));

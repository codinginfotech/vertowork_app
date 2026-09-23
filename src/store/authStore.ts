import {create} from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type UserRole = 'freelancer' | 'client' | 'admin';

export interface HireHubUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isVerified?: boolean;
  avatar?: string;
}

interface AuthState {
  // State
  token: string | null;
  user: HireHubUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isHydrated: boolean;

  // Actions
  setAuth: (token: string, user: HireHubUser) => Promise<void>;
  clearAuth: () => Promise<void>;
  hydrateFromStorage: () => Promise<void>;
  setLoading: (loading: boolean) => void;
  updateUser: (updates: Partial<HireHubUser>) => void;
}

const TOKEN_KEY = 'hirehub_token';
const USER_KEY = 'hirehub_user';

export const useAuthStore = create<AuthState>((set, get) => ({
  // Initial state
  token: null,
  user: null,
  isAuthenticated: false,
  isLoading: false,
  isHydrated: false,

  setAuth: async (token: string, user: HireHubUser) => {
    if (!token || !user) {
      console.warn('[authStore] Warning: setAuth called with undefined/null token or user:', { token, user });
      set({ token: token || null, user: user || null, isAuthenticated: !!(token && user) });
      return;
    }
    const normalizedUser = {
      ...user,
      id: user.id || (user as any)._id || '',
    };
    try {
      await AsyncStorage.setItem(TOKEN_KEY, token);
      await AsyncStorage.setItem(USER_KEY, JSON.stringify(normalizedUser));
      set({token, user: normalizedUser, isAuthenticated: true});
    } catch (err) {
      console.error('[authStore] Failed to persist auth:', err);
    }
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
    } catch (err) {
      console.error('[authStore] Failed to clear auth:', err);
    }
    set({token: null, user: null, isAuthenticated: false});
  },

  // ─── Restore auth from AsyncStorage on app launch ───
  hydrateFromStorage: async () => {
    console.log('[authStore] hydrateFromStorage start');
    set({isLoading: true});
    try {
      console.log('[authStore] Getting TOKEN_KEY...');
      const token = await AsyncStorage.getItem(TOKEN_KEY);
      console.log('[authStore] Token retrieved:', token);

      // ── Guard: discard stale mock tokens from old Google Sign-In ──
      // Real tokens are JWTs from the Express backend. Mock tokens start
      // with 'mock_' and had a hardcoded role='freelancer', causing wrong routing.
      if (token && token.startsWith('mock_')) {
        console.warn('[authStore] Stale mock token detected — clearing session. User must re-login.');
        await AsyncStorage.removeItem(TOKEN_KEY);
        await AsyncStorage.removeItem(USER_KEY);
        return; // isHydrated set in finally block below
      }

      console.log('[authStore] Getting USER_KEY...');
      const userStr = await AsyncStorage.getItem(USER_KEY);
      console.log('[authStore] User retrieved:', userStr);

      if (token && userStr) {
        let user: HireHubUser = JSON.parse(userStr);
        user = {
          ...user,
          id: user.id || (user as any)._id || '',
        };
        set({token, user, isAuthenticated: true});
        console.log('[authStore] Authenticated user:', user.email);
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
      console.log('[authStore] hydrateFromStorage finally, isHydrated=true');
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

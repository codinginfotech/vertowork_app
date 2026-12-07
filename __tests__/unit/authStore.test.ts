/**
 * Login state and the account switch: every sign-in starts in the account
 * signed up as; a switch changes the mode, never accountRole; agency only in
 * freelancer mode, client account only in client mode; restored after restart.
 */
const mem: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => (k in mem ? mem[k] : null)),
    setItem: jest.fn(async (k: string, v: string) => {
      mem[k] = v;
    }),
    removeItem: jest.fn(async (k: string) => {
      delete mem[k];
    }),
  },
}));
jest.mock('../../src/services/firebaseAuth', () => ({ firebaseSignOut: jest.fn(async () => {}) }));

import { useAuthStore } from '../../src/store/authStore';

const agency = { _id: 'ag1', name: 'Coding Infotech', slug: 'coding-infotech', logo: null };
const page = { _id: 'bp1', name: 'Asha Studio' };

beforeEach(async () => {
  for (const k of Object.keys(mem)) delete mem[k];
  useAuthStore.setState({ token: null, user: null, isAuthenticated: false, agency: null, businessPage: null });
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

it('sign-in starts in the sign-up role and clears any old mode', async () => {
  useAuthStore.setState({ agency, businessPage: page });
  await useAuthStore.getState().setAuth('t1', { _id: 'u1', name: 'A', email: 'a@x.io', role: 'freelancer' } as any);
  const s = useAuthStore.getState();
  expect(s.user).toMatchObject({ id: 'u1', role: 'freelancer', accountRole: 'freelancer' });
  expect(s.agency).toBeNull();
  expect(s.businessPage).toBeNull();
  expect(s.isAuthenticated).toBe(true);
});

it('switching to client keeps accountRole and drops the agency', async () => {
  await useAuthStore.getState().setAuth('t1', { id: 'u1', name: 'A', email: 'a@x.io', role: 'freelancer' } as any);
  await useAuthStore.getState().applyAccountSwitch('t2', 'freelancer', agency, null);
  expect(useAuthStore.getState().agency).toEqual(agency);
  await useAuthStore.getState().applyAccountSwitch('t3', 'client', agency, page);
  const s = useAuthStore.getState();
  expect(s.token).toBe('t3');
  expect(s.user).toMatchObject({ role: 'client', accountRole: 'freelancer' });
  expect(s.agency).toBeNull();
  expect(s.businessPage).toEqual(page);
});

it('a client account is never kept in freelancer mode', async () => {
  await useAuthStore.getState().setAuth('t1', { id: 'u1', name: 'A', email: 'a@x.io', role: 'client' } as any);
  await useAuthStore.getState().applyAccountSwitch('t2', 'freelancer', null, page);
  expect(useAuthStore.getState().businessPage).toBeNull();
  expect(useAuthStore.getState().user?.accountRole).toBe('client');
});

it('the mode survives an app restart', async () => {
  await useAuthStore.getState().setAuth('t1', { id: 'u1', name: 'A', email: 'a@x.io', role: 'freelancer' } as any);
  await useAuthStore.getState().applyAccountSwitch('t2', 'freelancer', agency, null);
  useAuthStore.setState({ token: null, user: null, isAuthenticated: false, agency: null, businessPage: null });
  await useAuthStore.getState().hydrateFromStorage();
  const s = useAuthStore.getState();
  expect(s.token).toBe('t2');
  expect(s.agency).toEqual(agency);
  expect(s.isHydrated).toBe(true);
});

it('old sessions get accountRole from their role', async () => {
  mem.hirehub_token = 'old';
  mem.hirehub_user = JSON.stringify({ _id: 'u9', name: 'B', email: 'b@x.io', role: 'client' });
  await useAuthStore.getState().hydrateFromStorage();
  expect(useAuthStore.getState().user).toMatchObject({ id: 'u9', accountRole: 'client' });
});

it('sign out clears token, user and mode', async () => {
  await useAuthStore.getState().setAuth('t1', { id: 'u1', name: 'A', email: 'a@x.io', role: 'freelancer' } as any);
  await useAuthStore.getState().applyAccountSwitch('t2', 'freelancer', agency, null);
  await useAuthStore.getState().clearAuth();
  const s = useAuthStore.getState();
  expect(s.token).toBeNull();
  expect(s.agency).toBeNull();
  expect(Object.keys(mem)).toHaveLength(0);
});

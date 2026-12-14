/**
 * Account switch, agency mode and client accounts — the website's rules
 * (vertowork_frontend/src/components/common/Header.tsx):
 *
 * - Freelancer ⇄ client changes only the session's mode, never the account
 *   signed up as (user.accountRole).
 * - Agency mode = freelancer mode + the agency acted for. The agency is "me" in
 *   chats, calls, jobs, proposals and the wallet; the server checks every
 *   permission.
 * - Client accounts (business pages) are client workspaces of accounts signed
 *   up as freelancers; opening one switches to client mode.
 * - Only accounts signed up as freelancers create client accounts or an agency.
 */
import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore, type ActiveAgency, type ActiveBusinessPage } from '../store/authStore';
import { switchAccountRequest, getBusinessPages } from '../api/accountApi';
import {
  getAgency,
  getMyAgencies,
  getMyAgencyInvites,
  type AgencyPermission,
  type MyAgency,
} from '../api/agencyApi';
import { navigationRef } from '../navigation/navigationRef';
import { resetSharedSocket } from './useSocket';
import { useChatStore } from '../store/chatStore';
import { apiErrorMessage } from '../utils/errors';

/** The agency this session works for (agency mode), else null. */
export function useAgencyMode(): ActiveAgency | null {
  return useAuthStore(s => (s.user?.role === 'freelancer' ? s.agency : null));
}

/**
 * Who "I" am in chats and calls: the agency's id in agency mode (the whole team
 * shares its inbox), otherwise the signed-in person.
 */
export function useActingUserId(): string {
  return useAuthStore(s =>
    s.user?.role === 'freelancer' && s.agency?._id ? s.agency._id : s.user?.id || '',
  );
}

/** Same, outside React. */
export const actingUserId = (): string => {
  const s = useAuthStore.getState();
  return s.user?.role === 'freelancer' && s.agency?._id ? s.agency._id : s.user?.id || '';
};

/**
 * The client account the client side works in (website: /business-dashboard/:id),
 * or undefined for the default Client account. Job lists and new jobs use it.
 */
export function useActiveBusinessPageId(): string | undefined {
  return useAuthStore(s => (s.user?.role === 'client' ? s.businessPage?._id : undefined));
}

/** True when the account was signed up as a freelancer (website: hasBusinessPages). */
export function useIsFreelancerSignup(): boolean {
  return useAuthStore(s => s.user?.accountRole === 'freelancer');
}

export function useMyAgencies(enabled = true) {
  const userId = useAuthStore(s => s.user?.id);
  return useQuery({
    queryKey: ['agencies', 'mine', userId],
    queryFn: getMyAgencies,
    enabled: enabled && !!userId,
    staleTime: 60_000,
  });
}

export function useMyAgencyInvites(enabled = true) {
  const userId = useAuthStore(s => s.user?.id);
  return useQuery({
    queryKey: ['agency-invites', 'mine', userId],
    queryFn: getMyAgencyInvites,
    enabled: enabled && !!userId,
    staleTime: 60_000,
  });
}

export function useBusinessPages(enabled = true) {
  const userId = useAuthStore(s => s.user?.id);
  return useQuery({
    queryKey: ['business-pages', userId],
    queryFn: getBusinessPages,
    enabled: enabled && !!userId,
    staleTime: 60_000,
  });
}

/** GET /api/agencies/:id answers 404 to anyone who isn't an active member (removed, left, agency closed). */
const isAgencyGone = (err: unknown) => (err as { status?: number } | null)?.status === 404;

/** The agency being left after losing access, so only one screen runs the switch. */
let leavingAgencyId: string | null = null;

/**
 * The agency of agency mode with my role and permissions in it, fresh from the
 * server (an owner may change them at any time).
 *
 * A member removed since the switch still holds an agency-mode token, and the
 * server then quietly acts as the person (lib/actor.ts). So every screen that
 * uses this re-checks on mount, and losing access switches back to the
 * freelancer account with a message.
 */
export function useActiveAgency() {
  const active = useAgencyMode();
  const query = useQuery({
    queryKey: ['agency', active?._id],
    queryFn: () => getAgency(active!._id),
    enabled: !!active?._id,
    staleTime: 30_000,
    refetchOnMount: 'always',
    retry: (count, err) => !isAgencyGone(err) && count < 1,
  });
  const gone = !!active && isAgencyGone(query.error);
  const { switchAccount } = useAccountSwitch();
  useEffect(() => {
    if (!gone || !active || leavingAgencyId === active._id) return;
    leavingAgencyId = active._id;
    const name = active.name;
    switchAccount({ kind: 'freelancer' }).then(ok => {
      leavingAgencyId = null;
      if (ok) {
        Alert.alert(
          'Agency not available',
          `You're no longer a member of ${name || 'this agency'}. You're back in your freelancer account.`,
        );
      } else {
        Alert.alert(
          'Agency not available',
          `You're no longer a member of ${name || 'this agency'}, and we couldn't switch you back to your freelancer account. Please check your connection and use "Switch to Freelancer".`,
        );
      }
    });
  }, [gone, active, switchAccount]);
  const agency: MyAgency | undefined = query.data?.agency;
  /** Outside agency mode everything is allowed (the server says the same). */
  const can = (p: AgencyPermission) => !active || !!agency?.myPermissions?.[p];
  return { active, agency, memberCount: query.data?.memberCount ?? 1, can, gone, ...query };
}

export type SwitchTarget =
  | { kind: 'freelancer' }
  | { kind: 'client'; businessPage?: ActiveBusinessPage | null }
  | { kind: 'agency'; agency: ActiveAgency };

/** Where each mode starts (website: dashboardFor / agency-dashboard / business-dashboard). */
const homeFor = (target: SwitchTarget) => (target.kind === 'client' ? 'ClientHome' : 'FreelancerHome');

/**
 * Switches mode. The server issues a token for the new mode (same rules as the
 * website's session switch); then, like the website's full page load, every
 * cache and the socket start over and the app opens the new home screen.
 */
export function useAccountSwitch() {
  const queryClient = useQueryClient();
  const [switching, setSwitching] = useState<string | null>(null);
  const [error, setError] = useState('');

  const switchAccount = useCallback(
    async (target: SwitchTarget, key: string = target.kind) => {
      const state = useAuthStore.getState();
      const role: 'freelancer' | 'client' = target.kind === 'client' ? 'client' : 'freelancer';
      const agency = target.kind === 'agency' ? target.agency : null;
      const businessPage = target.kind === 'client' ? target.businessPage ?? null : null;
      const currentAgencyId = state.user?.role === 'freelancer' ? state.agency?._id ?? null : null;
      const sameMode = state.user?.role === role && currentAgencyId === (agency?._id ?? null);
      const samePage = (state.businessPage?._id ?? null) === (businessPage?._id ?? null);

      setError('');
      if (sameMode && samePage) {
        if (navigationRef.isReady()) navigationRef.navigate(homeFor(target) as never);
        return true;
      }
      setSwitching(key);
      try {
        let token = state.token as string;
        if (!sameMode) {
          const r = await switchAccountRequest(role, agency?._id ?? null);
          if (r.role !== role || (r.agencyId ?? null) !== (agency?._id ?? null) || !r.token) {
            throw new Error("Couldn't switch account. Please try again.");
          }
          token = r.token;
        }
        await state.applyAccountSwitch(token, role, agency, businessPage);
        // A fresh start in the new mode, like the website's full page load.
        resetSharedSocket();
        queryClient.clear();
        // Unread badges belong to the previous inbox (personal vs agency).
        useChatStore.setState({ unreadCounts: {}, totalUnread: 0 });
        if (navigationRef.isReady()) {
          navigationRef.reset({ index: 0, routes: [{ name: homeFor(target) }] });
        }
        return true;
      } catch (err: any) {
        setError(apiErrorMessage(err, "Couldn't switch account."));
        return false;
      } finally {
        setSwitching(null);
      }
    },
    [queryClient],
  );

  return { switchAccount, switching, error, setError };
}

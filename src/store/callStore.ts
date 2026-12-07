/**
 * callStore — global call state
 * Replaces the navigation approach so calls display as a Modal overlay
 * on top of whatever screen is currently visible.
 */
import { create } from 'zustand';

export interface ActiveCallParams {
  chatId: string;
  otherUserId: string;
  otherUserName: string;
  isOutgoing: boolean;
  offer?: any; // RTCSessionDescriptionInit for incoming calls
}

interface CallStoreState {
  activeCall: ActiveCallParams | null;
  /** Media is flowing (not ringing any more). */
  connected: boolean;
  startCall: (params: ActiveCallParams) => void;
  markConnected: () => void;
  endCall: () => void;
}

export const useCallStore = create<CallStoreState>((set) => ({
  activeCall: null,
  connected: false,
  startCall: (params) => set({ activeCall: params, connected: false }),
  markConnected: () => set({ connected: true }),
  endCall: () => set({ activeCall: null, connected: false }),
}));

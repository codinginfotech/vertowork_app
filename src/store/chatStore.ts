/**
 * VertoWork Mobile — Chat Store
 * Manages socket instance, active chat, unread counts, typing indicators, and online presence
 */
import { create } from 'zustand';
import type { Socket } from 'socket.io-client';

/**
 * "typing..." clears itself if no typing:stop arrives (the peer's app was
 * killed or lost the network). The app re-sends typing:start while typing,
 * so this only fires once the peer has really gone quiet.
 */
export const TYPING_EXPIRY_MS = 8000;
const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();

interface ChatState {
  // Socket
  socket: Socket | null;
  isConnected: boolean;

  // Active chat context
  activeChatId: string | null;

  // The app is in the foreground. A chat left open behind the home screen
  // is not being read.
  appActive: boolean;

  // Unread counts per chatId (for conversation list badges)
  unreadCounts: Record<string, number>;

  // Global unread total (for tab badge)
  totalUnread: number;

  // Typing users per chatId
  typingUsers: Record<string, string[]>;

  // Online users
  onlineUsers: Record<string, boolean>;

  // Optimistic messages cache (pending messages not yet confirmed by server)
  pendingMessages: Record<string, any[]>;

  // Actions
  setSocket: (socket: Socket | null) => void;
  setConnected: (connected: boolean) => void;
  setActiveChatId: (chatId: string | null) => void;
  setAppActive: (active: boolean) => void;
  setUnreadCount: (chatId: string, count: number) => void;
  incrementUnread: (chatId: string) => void;
  clearUnread: (chatId: string) => void;
  setTotalUnread: (count: number) => void;
  setTyping: (chatId: string, userId: string, isTyping: boolean) => void;
  setOnline: (userId: string, online: boolean) => void;
  isUserOnline: (userId: string) => boolean;
  addPendingMessage: (chatId: string, message: any) => void;
  removePendingMessage: (chatId: string, tempId: string) => void;
  reset: () => void;
}

export const useChatStore = create<ChatState>((set, get) => ({
  socket: null,
  isConnected: false,
  activeChatId: null,
  appActive: true,
  unreadCounts: {},
  totalUnread: 0,
  typingUsers: {},
  onlineUsers: {},
  pendingMessages: {},

  setSocket: (socket) => set({ socket }),
  setConnected: (connected) => set({ isConnected: connected }),
  setActiveChatId: (chatId) => set({ activeChatId: chatId }),
  setAppActive: (active) => set({ appActive: active }),

  setUnreadCount: (chatId, count) => set(state => {
    const updated = { ...state.unreadCounts, [chatId]: count };
    const total = Object.values(updated).reduce((sum, c) => sum + c, 0);
    return { unreadCounts: updated, totalUnread: total };
  }),

  incrementUnread: (chatId) => set(state => {
    const current = state.unreadCounts[chatId] ?? 0;
    const updated = { ...state.unreadCounts, [chatId]: current + 1 };
    const total = Object.values(updated).reduce((sum, c) => sum + c, 0);
    return { unreadCounts: updated, totalUnread: total };
  }),

  clearUnread: (chatId) => set(state => {
    const updated = { ...state.unreadCounts, [chatId]: 0 };
    const total = Object.values(updated).reduce((sum, c) => sum + c, 0);
    return { unreadCounts: updated, totalUnread: total };
  }),

  setTotalUnread: (count) => set({ totalUnread: count }),

  setTyping: (chatId, userId, isTyping) => set(state => {
    const key = `${chatId}|${userId}`;
    const timer = typingTimers.get(key);
    if (timer) clearTimeout(timer);
    typingTimers.delete(key);
    if (isTyping) {
      typingTimers.set(key, setTimeout(() => get().setTyping(chatId, userId, false), TYPING_EXPIRY_MS));
    }
    const current = state.typingUsers[chatId] ?? [];
    let updated: string[];
    if (isTyping) {
      updated = current.includes(userId) ? current : [...current, userId];
    } else {
      updated = current.filter(id => id !== userId);
    }
    return { typingUsers: { ...state.typingUsers, [chatId]: updated } };
  }),

  setOnline: (userId, online) => set(state => ({
    onlineUsers: { ...state.onlineUsers, [userId]: online }
  })),

  isUserOnline: (userId) => !!get().onlineUsers[userId],

  addPendingMessage: (chatId, message) => set(state => {
    const current = state.pendingMessages[chatId] ?? [];
    return { pendingMessages: { ...state.pendingMessages, [chatId]: [...current, message] } };
  }),

  removePendingMessage: (chatId, tempId) => set(state => {
    const current = state.pendingMessages[chatId] ?? [];
    return {
      pendingMessages: {
        ...state.pendingMessages,
        [chatId]: current.filter((m: any) => m._id !== tempId),
      },
    };
  }),

  reset: () => set({
    socket: null,
    isConnected: false,
    activeChatId: null,
    appActive: true,
    unreadCounts: {},
    totalUnread: 0,
    typingUsers: {},
    onlineUsers: {},
    pendingMessages: {},
  }),
}));

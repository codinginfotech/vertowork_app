/**
 * VertoWork Mobile — Socket Hook
 * Manages the socket.io connection lifecycle.
 * Uses the same socket events as the website — no backend changes.
 */
import { useEffect, useRef, useCallback } from 'react';
import { AppState } from 'react-native';
import { io, Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { SOCKET_URL } from '../config/env';
import { useAuthStore } from '../store/authStore';
import { useChatStore } from '../store/chatStore';
import { useCallStore } from '../store/callStore';
import { upsertMessage } from '../utils/chatMessages';

/**
 * ONE socket per app session, shared by every caller of useSocket().
 * SocketBridge (app-wide) and the chat screens all call this hook; without a
 * module-level singleton each caller built its own socket, so the server saw
 * the same user join twice and every 'message:received' handler ran twice
 * (double-counted unread badges).
 */
let sharedSocket: Socket | null = null;
/**
 * "<person id>|<agency id>|<token>": a new person, agency mode or token (account
 * switch) gets a new socket. The server identifies the socket by the token it
 * sent in the handshake, so a switched account must reconnect.
 */
let sharedSocketUserId: string | null = null;

/** Everything the server may have sent while this device was offline. */
function refreshAfterGap(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ['chat-list'] });
  queryClient.invalidateQueries({ queryKey: ['chat-messages'] });
  queryClient.invalidateQueries({ queryKey: ['chat-requests'] });
  queryClient.invalidateQueries({ queryKey: ['notificationsCount'] });
}

/**
 * Foreground / background, once per app session: a chat left open behind the
 * home screen is not being read, and coming back reconnects (if the socket
 * gave up) and catches up on what was missed.
 */
let appStateWatched = false;
function watchAppState(queryClient: ReturnType<typeof useQueryClient>) {
  if (appStateWatched) return;
  appStateWatched = true;
  AppState.addEventListener('change', state => {
    const active = state === 'active';
    useChatStore.getState().setAppActive(active);
    if (!active) return;
    if (sharedSocket && !sharedSocket.connected) sharedSocket.connect();
    refreshAfterGap(queryClient);
  });
}

/** Drops the session socket (account switch); the next useSocket() makes a new one. */
export function resetSharedSocket() {
  if (sharedSocket) {
    try { sharedSocket.disconnect(); } catch (_) {}
  }
  sharedSocket = null;
  sharedSocketUserId = null;
  useChatStore.getState().setSocket(null);
  useChatStore.getState().setConnected(false);
}

export function useSocket() {
  const { user } = useAuthStore();
  // Agency mode: the agency is "me" in chats and calls (website: ChatWindow's
  // userId is the agency id); the socket also joins the agency's room.
  const agencyId = useAuthStore(s => (s.user?.role === 'freelancer' ? s.agency?._id ?? null : null));
  const me = agencyId || user?.id || '';
  const token = useAuthStore(s => s.token);
  const socketKey = user?.id && token ? `${user.id}|${agencyId ?? ''}|${token}` : null;
  const {
    socket,
    setSocket,
    setConnected,
    setTyping,
    setOnline,
    incrementUnread,
    activeChatId,
  } = useChatStore();
  const queryClient = useQueryClient();
  const socketRef = useRef<Socket | null>(null);
  const currentChatIdRef = useRef<string | null>(null);

  // Keep ref in sync with store
  useEffect(() => {
    currentChatIdRef.current = activeChatId;
  }, [activeChatId]);

  const connect = useCallback(() => {
    if (!user?.id || !socketKey) return;

    // Reuse the session socket if one already exists for this user and mode.
    if (sharedSocket && sharedSocketUserId === socketKey) {
      socketRef.current = sharedSocket;
      setSocket(sharedSocket);
      if (!sharedSocket.connected) sharedSocket.connect();
      return;
    }

    // A different user signed in — drop the old socket before making a new one.
    if (sharedSocket && sharedSocketUserId !== socketKey) {
      try { sharedSocket.disconnect(); } catch (_) {}
      sharedSocket = null;
      sharedSocketUserId = null;
    }

    if (socketRef.current?.connected) return;

    console.log('[Socket] Connecting to', SOCKET_URL);
    watchAppState(queryClient);

    const s = io(SOCKET_URL, {
      transports: ['websocket'],
      // The server only lets a socket join its own rooms: it identifies the
      // user from this token (read again on every reconnect).
      auth: cb => cb({ token: useAuthStore.getState().token }),
      reconnection: true,
      // Never give up: once retries ran out, live messages, badges and calls
      // stopped until a chat screen mounted again.
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 10000,
      timeout: 20000,
      // One socket per account: a new token must not reuse the old connection.
      forceNew: true,
    });

    let connectedBefore = false;
    s.on('connect', () => {
      console.log('[Socket] Connected:', s.id);
      setConnected(true);
      // Messages, requests and notifications sent while offline are not replayed.
      if (connectedBefore) refreshAfterGap(queryClient);
      connectedBefore = true;
      // Register user presence (the server uses the handshake's user, not this id).
      s.emit('user:join', user.id);
      // The agency's messages and calls reach its members through its room.
      if (agencyId) s.emit('agency:join', { agencyId });
      // Rooms don't survive a reconnect: typing and read receipts need this one.
      const openChatId = useChatStore.getState().activeChatId;
      if (openChatId) s.emit('join:chat', { chatId: openChatId, userId: me });
    });

    s.on('disconnect', (reason) => {
      console.log('[Socket] Disconnected:', reason);
      setConnected(false);
    });

    s.on('connect_error', (err) => {
      console.warn('[Socket] Connection error:', err.message);
    });

    // ── Real-time message received ─────────────────────────────────────────
    s.on('message:received', ({ chatId, message }: { chatId: string; message: any }) => {
      console.log('[Socket] message:received in', chatId);

      // Update message cache optimistically
      // upsertMessage de-dupes: the same message can arrive twice (chat room +
      // personal room) and may already be on screen as an optimistic send. The
      // server sends my own messages back once stored: that means sent.
      const own = String(message?.senderId) === String(me);
      queryClient.setQueryData(['chat-messages', chatId], (old: any) => {
        if (!old) return old;
        return {
          ...old,
          messages: upsertMessage(old.messages, own ? { ...message, deliveryStatus: 'sent' } : message),
        };
      });

      // Increment unread if not currently viewing this chat (an open chat behind
      // the home screen isn't being viewed).
      const { activeChatId: openChatId, appActive } = useChatStore.getState();
      if (!own && (openChatId !== chatId || !appActive)) {
        incrementUnread(chatId);
      }

      // Refresh conversation list to update last message preview
      queryClient.invalidateQueries({ queryKey: ['chat-list'] });
      // The client assigning the job is announced in the chat: recheck it, so
      // the freelancer's Milestones button appears without leaving the chat.
      if (!own) queryClient.invalidateQueries({ queryKey: ['assigned-job', chatId] });
    });

    // ── Edited, deleted or pinned (either side, any device) ───────────────
    s.on('message:updated', ({ chatId, message }: { chatId: string; message: any }) => {
      if (!chatId || !message?._id) return;
      queryClient.setQueryData(['chat-messages', chatId], (old: any) =>
        old ? { ...old, messages: upsertMessage(old.messages, message) } : old,
      );
      queryClient.invalidateQueries({ queryKey: ['chat-list'] });
    });

    // ── Scheduled call created, moved or cancelled ────────────────────────
    s.on('scheduled_call:updated', ({ call }: { call: any }) => {
      if (!call?._id) return;
      queryClient.setQueryData(['scheduled-calls', call.chatId], (old: any[] | undefined) => {
        const list = old ? [...old] : [];
        const i = list.findIndex(c => c._id === call._id);
        if (i >= 0) list[i] = call;
        else list.push(call);
        return list.sort((a, b) => String(a.startAt).localeCompare(String(b.startAt)));
      });
    });

    // ── Chat requests ─────────────────────────────────────────────────────
    s.on('chat:request:received', () => {
      queryClient.invalidateQueries({ queryKey: ['chat-requests'] });
    });
    s.on('chat:accepted', () => {
      queryClient.invalidateQueries({ queryKey: ['chat-list'] });
    });

    // ── Peer read our messages ────────────────────────────────────────────
    // Server payload: { chatId, userId, readAt }. Mark everything we sent in
    // that chat as read by them, so the ticks flip without a refetch.
    s.on('message:read', ({ chatId, userId }: { chatId: string; userId: string }) => {
      if (!chatId || userId === me) return;
      queryClient.setQueryData(['chat-messages', chatId], (old: any) => {
        if (!old?.messages) return old;
        return {
          ...old,
          messages: old.messages.map((m: any) =>
            m.senderId === me && !(m.readBy || []).includes(userId)
              ? { ...m, readBy: [...(m.readBy || []), userId] }
              : m,
          ),
        };
      });
    });

    // ── Typing indicators ─────────────────────────────────────────────────
    s.on('typing:user', ({ chatId, userId, isTyping }: { chatId: string; userId: string; isTyping: boolean }) => {
      if (userId !== me && userId !== user.id) {
        setTyping(chatId, userId, isTyping);
      }
    });

    // ── Online/offline status ─────────────────────────────────────────────
    s.on('user:status_change', ({ userId, isOnline }: { userId: string; isOnline: boolean }) => {
      setOnline(userId, isOnline);
    });

    s.on('user:status_response', ({ userId, isOnline }: { userId: string; isOnline: boolean }) => {
      setOnline(userId, isOnline);
    });

    // ── Message restriction notice ─────────────────────────────────────────
    s.on('message:restricted', ({ reason }: { reason: string }) => {
      // Will be handled via the store — components subscribe to the restricted reason
      console.warn('[Socket] Message restricted:', reason);
      // Store the restriction reason temporarily for UI display
      useChatStore.setState({ lastRestrictionReason: reason } as any);
    });

    // ── Notifications ─────────────────────────────────────────────────────
    s.on('notification:new', (notification: any) => {
      console.log('[Socket] New notification:', notification?.title);
      // NOTE: the badge query is keyed ['notificationsCount', userId] — the old
      // ['unread-count'] key matched nothing, so the count never refreshed when
      // a notification arrived.
      queryClient.invalidateQueries({ queryKey: ['notificationsCount'] });
      queryClient.invalidateQueries({ queryKey: ['unread-count'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      // Milestone and payment events arrive as notifications (as on the website).
      queryClient.invalidateQueries({ queryKey: ['milestones'] });
      queryClient.invalidateQueries({ queryKey: ['escrow-status'] });
      queryClient.invalidateQueries({ queryKey: ['assigned-job'] });
    });

    // ── WebRTC call signaling ─────────────────────────────────────────────
    s.on('call:incoming', ({ chatId, fromUserId, fromName, offer }) => {
      console.log('[Socket] Incoming call from', fromName);
      const { activeCall: current, connected } = useCallStore.getState();
      if (current) {
        // Both tapped Call at the same moment: the lower id answers the other's
        // call and the higher keeps calling, so exactly one call goes ahead.
        if (
          current.isOutgoing &&
          !connected &&
          current.otherUserId === fromUserId &&
          String(me) < String(fromUserId)
        ) {
          useCallStore.getState().startCall({
            chatId,
            otherUserId: fromUserId,
            otherUserName: fromName,
            isOutgoing: false,
            offer,
          });
        }
        // Otherwise no automatic "busy": this user's other devices, or (for a
        // call to an agency) other team members, may still answer it.
        return;
      }
      try {
        useCallStore.getState().startCall({
          chatId,
          otherUserId: fromUserId,
          otherUserName: fromName,
          isOutgoing: false,
          offer,
        });
      } catch (err) {
        console.warn('[Socket] Failed to show incoming call overlay:', err);
      }
    });

    socketRef.current = s;
    sharedSocket = s;
    sharedSocketUserId = socketKey;
    setSocket(s);
  }, [user?.id, socketKey, agencyId, me, setSocket, setConnected, setTyping, setOnline, incrementUnread, queryClient]);

  const disconnect = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
      setSocket(null);
      setConnected(false);
    }
  }, [setSocket, setConnected]);

  const joinChat = useCallback((chatId: string) => {
    const s = socketRef.current || socket;
    if (s && me) {
      s.emit('join:chat', { chatId, userId: me });
      console.log('[Socket] Joined chat:', chatId);
    }
  }, [socket, me]);

  const leaveChat = useCallback((_chatId: string) => {
    // Socket.io leaves room on next join; no explicit leave needed
  }, []);

  const startTyping = useCallback((chatId: string) => {
    const s = socketRef.current || socket;
    if (s && me) {
      s.emit('typing:start', { chatId, userId: me });
    }
  }, [socket, me]);

  const stopTyping = useCallback((chatId: string) => {
    const s = socketRef.current || socket;
    if (s && me) {
      s.emit('typing:stop', { chatId, userId: me });
    }
  }, [socket, me]);

  const checkOnline = useCallback((userId: string) => {
    const s = socketRef.current || socket;
    if (s) {
      s.emit('user:check_online', userId);
    }
  }, [socket]);

  // ── WebRTC signaling helpers ───────────────────────────────────────────────
  const sendCallOffer = useCallback((toUserId: string, offer: any, chatId: string, fromName: string) => {
    const s = socketRef.current || socket;
    if (s && me) {
      s.emit('call:offer', {
        toUserId,
        fromUserId: me,
        fromName,
        chatId,
        offer,
      });
    }
  }, [socket, me]);

  const sendCallAnswer = useCallback((toUserId: string, answer: any) => {
    const s = socketRef.current || socket;
    if (s) s.emit('call:answer', { toUserId, answer });
  }, [socket]);

  const sendIceCandidate = useCallback((toUserId: string, candidate: any) => {
    const s = socketRef.current || socket;
    if (s) s.emit('call:ice', { toUserId, candidate });
  }, [socket]);

  const rejectCall = useCallback((toUserId: string) => {
    const s = socketRef.current || socket;
    if (s) s.emit('call:reject', { toUserId, reason: 'busy' });
  }, [socket]);

  const endCall = useCallback((toUserId: string) => {
    const s = socketRef.current || socket;
    if (s) s.emit('call:end', { toUserId });
  }, [socket]);

  // ── Lifecycle ──────────────────────────────────────────────────────────────
  // Also after resetSharedSocket() (account switch) dropped the socket while
  // the key stayed the same.
  useEffect(() => {
    if (socketKey) {
      connect();
    }
    return () => {
      // Don't disconnect on unmount — keep socket alive for the app session
    };
  }, [socketKey, connect, socket]);

  return {
    socket: socketRef.current || socket,
    joinChat,
    leaveChat,
    startTyping,
    stopTyping,
    checkOnline,
    sendCallOffer,
    sendCallAnswer,
    sendIceCandidate,
    rejectCall,
    endCall,
    connect,
    disconnect,
  };
}

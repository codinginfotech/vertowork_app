/**
 * SocketBridge — keeps the realtime connection alive for the whole session.
 *
 * Previously useSocket() was only called from MessagesScreen/ChatDetailScreen,
 * which meant the socket did not exist until the user opened Messages. That
 * broke two things app-wide:
 *   - incoming calls (GlobalCallOverlay reads the socket from the store)
 *   - live messages / notification counts on every other screen
 *
 * It also seeds the per-chat unread counts from the server, so the Messages tab
 * badge is correct on launch instead of starting at zero and only counting what
 * arrives while the app happens to be open.
 *
 * Renders nothing.
 */
import {useEffect} from 'react';
import {useAuthStore} from '../../store/authStore';
import {useChatStore} from '../../store/chatStore';
import {useSocket} from '../../hooks/useSocket';
import {useChatList} from '../../hooks/useChat';

export default function SocketBridge() {
  const {isAuthenticated} = useAuthStore();

  // Establishes (and keeps) the socket connection for the session.
  useSocket();

  const {data: conversations} = useChatList();
  const setUnreadCount = useChatStore(s => s.setUnreadCount);
  const activeChatId = useChatStore(s => s.activeChatId);

  useEffect(() => {
    if (!isAuthenticated || !Array.isArray(conversations)) return;
    conversations.forEach((c: any) => {
      // Never resurrect a badge for the chat currently on screen.
      const count = c._id === activeChatId ? 0 : c.unreadCount ?? 0;
      setUnreadCount(c._id, count);
    });
  }, [conversations, isAuthenticated, activeChatId, setUnreadCount]);

  return null;
}

/**
 * VertoWork Mobile — Notifications Hook
 * Connects notifications query/mutations with backend endpoints.
 * Supports automated polling for unread count synchronization.
 */
import {useQuery, useMutation, useQueryClient} from '@tanstack/react-query';
import {
  getNotifications,
  getUnreadNotificationsCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
} from '../api/profileApi';
import {useChatStore} from '../store/chatStore';

export interface NotificationMeta {
  jobId?: string | null;
  chatId?: string | null;
  proposalId?: string | null;
  jobTitle?: string | null;
  amount?: number | null;
}

export interface Notification {
  _id: string;
  type: 'message' | 'job_invite' | 'proposal_update' | 'recommended_job' | 'contract' | 'payment' | 'review' | 'missed_call' | 'scheduled_call';
  title: string;
  body: string;
  meta: NotificationMeta;
  link: string | null;
  isRead: boolean;
  createdAt: string;
  senderId?: {
    _id: string;
    name: string;
    image: string | null;
    role: string;
  } | null;
}

export function useNotificationsList(userId: string | undefined) {
  return useQuery<Notification[]>({
    queryKey: ['notifications', userId],
    queryFn: async () => {
      const res = await getNotifications(30, 0);
      if (!res.success) throw new Error(res.error || 'Failed to fetch notifications');
      return res.notifications as Notification[];
    },
    enabled: !!userId,
    staleTime: 15000,
  });
}

export function useNotificationsUnreadCount(userId: string | undefined) {
  const live = useChatStore(s => s.isConnected);
  return useQuery<number>({
    queryKey: ['notificationsCount', userId],
    queryFn: async () => {
      const res = await getUnreadNotificationsCount();
      if (!res.success) throw new Error(res.error || 'Failed to fetch unread count');
      return res.count as number;
    },
    enabled: !!userId,
    staleTime: 10000,
    // The socket refreshes this at once; polling only covers a lost connection.
    refetchInterval: live ? 5 * 60_000 : 30_000,
  });
}

export function useMarkNotificationAsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => markNotificationAsRead(id),
    // Optimistic: the badge must clear the instant the item is seen, not after
    // a network round-trip.
    onMutate: async (id: string) => {
      await qc.cancelQueries({queryKey: ['notifications']});
      await qc.cancelQueries({queryKey: ['notificationsCount']});

      const prevLists = qc.getQueriesData<Notification[]>({queryKey: ['notifications']});
      const prevCounts = qc.getQueriesData<number>({queryKey: ['notificationsCount']});

      let wasUnread = false;
      prevLists.forEach(([key, list]) => {
        if (!list) return;
        if (list.some(n => n._id === id && !n.isRead)) wasUnread = true;
        qc.setQueryData<Notification[]>(
          key,
          list.map(n => (n._id === id ? {...n, isRead: true} : n)),
        );
      });

      if (wasUnread) {
        prevCounts.forEach(([key, count]) => {
          if (typeof count === 'number') {
            qc.setQueryData<number>(key, Math.max(0, count - 1));
          }
        });
      }

      return {prevLists, prevCounts};
    },
    onError: (_err, _id, ctx) => {
      ctx?.prevLists?.forEach(([key, data]) => qc.setQueryData(key, data));
      ctx?.prevCounts?.forEach(([key, data]) => qc.setQueryData(key, data));
    },
    onSettled: () => {
      qc.invalidateQueries({queryKey: ['notifications']});
      qc.invalidateQueries({queryKey: ['notificationsCount']});
    },
  });
}

export function useMarkAllNotificationsAsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: markAllNotificationsAsRead,
    onMutate: async () => {
      await qc.cancelQueries({queryKey: ['notifications']});
      await qc.cancelQueries({queryKey: ['notificationsCount']});

      const prevLists = qc.getQueriesData<Notification[]>({queryKey: ['notifications']});
      const prevCounts = qc.getQueriesData<number>({queryKey: ['notificationsCount']});

      prevLists.forEach(([key, list]) => {
        if (!list) return;
        qc.setQueryData<Notification[]>(key, list.map(n => ({...n, isRead: true})));
      });
      prevCounts.forEach(([key]) => qc.setQueryData<number>(key, 0));

      return {prevLists, prevCounts};
    },
    onError: (_err, _vars, ctx) => {
      ctx?.prevLists?.forEach(([key, data]) => qc.setQueryData(key, data));
      ctx?.prevCounts?.forEach(([key, data]) => qc.setQueryData(key, data));
    },
    onSettled: () => {
      qc.invalidateQueries({queryKey: ['notifications']});
      qc.invalidateQueries({queryKey: ['notificationsCount']});
    },
  });
}

export function useDeleteNotification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteNotification(id),
    onSuccess: () => {
      qc.invalidateQueries({queryKey: ['notifications']});
      qc.invalidateQueries({queryKey: ['notificationsCount']});
    },
  });
}

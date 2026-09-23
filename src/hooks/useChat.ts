/**
 * VertoWork Mobile — Chat React Query Hooks
 * All data fetching hooks with caching, background polling, and optimistic updates.
 */
import {
  useQuery,
  useMutation,
  useQueryClient,
  useInfiniteQuery,
} from '@tanstack/react-query';
import {
  getChatList,
  getChatMessages,
  sendMessage,
  markMessagesRead,
  findOrCreateChat,
  getAssignedJob,
  assignJob,
  getMilestones,
  proposeMilestones,
  approveMilestone,
  requestRelease,
  approveRelease,
  requestRevision,
  createDispute,
  submitReview,
  getJobReview,
  uploadChatFile,
  getUnreadMessageCount,
  getChatFiles,
  type ChatMessage,
} from '../api/chatApi';
import { useAuthStore } from '../store/authStore';
import { useChatStore } from '../store/chatStore';
import { markAllNotificationsAsRead } from '../api/profileApi';

// ─── Conversation List ────────────────────────────────────────────────────────

export function useChatList() {
  const { user } = useAuthStore();
  return useQuery({
    queryKey: ['chat-list', user?.id],
    queryFn: () => getChatList(user!.id),
    enabled: !!user?.id,
    staleTime: 30_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    refetchOnMount: true,
  });
}

// ─── Messages ─────────────────────────────────────────────────────────────────

export function useChatMessages(chatId: string | null) {
  return useQuery({
    queryKey: ['chat-messages', chatId],
    queryFn: () => getChatMessages(chatId!),
    enabled: !!chatId,
    staleTime: 10_000,
    refetchOnMount: true,
  });
}

// ─── Send Message ─────────────────────────────────────────────────────────────

export function useSendMessage() {
  const queryClient = useQueryClient();
  const { user } = useAuthStore();

  return useMutation({
    mutationFn: ({ chatId, message }: { chatId: string; message: Partial<ChatMessage> }) =>
      sendMessage(chatId, message),

    // Optimistic update — add message immediately
    onMutate: async ({ chatId, message }) => {
      await queryClient.cancelQueries({ queryKey: ['chat-messages', chatId] });
      const prev = queryClient.getQueryData(['chat-messages', chatId]);
      const tempMessage = {
        _id: `temp_${Date.now()}`,
        senderId: user?.id,
        content: message.content || '',
        messageType: message.messageType || 'text',
        timestamp: new Date().toISOString(),
        readBy: [user?.id],
        ...message,
      };
      queryClient.setQueryData(['chat-messages', chatId], (old: any) => ({
        ...(old || { isFrozen: false, isAssigned: false }),
        messages: [...((old?.messages) || []), tempMessage],
      }));
      return { prev, tempMessage };
    },

    onError: (_err, { chatId }, context) => {
      if (context?.prev) {
        queryClient.setQueryData(['chat-messages', chatId], context.prev);
      }
    },

    onSettled: (_data, _err, { chatId }) => {
      queryClient.invalidateQueries({ queryKey: ['chat-messages', chatId] });
      queryClient.invalidateQueries({ queryKey: ['chat-list'] });
    },
  });
}

// ─── Mark Read ────────────────────────────────────────────────────────────────

export function useMarkRead() {
  const { user } = useAuthStore();
  const { clearUnread, socket } = useChatStore();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (chatId: string) => {
      await markMessagesRead(chatId, user!.id);
      await markAllNotificationsAsRead(chatId);
    },
    // WhatsApp behaviour: the badge must vanish the moment the chat is opened,
    // not after the server round-trip. Also drop the per-chat unread out of the
    // cached chat list so the list badge clears at the same instant.
    onMutate: (chatId: string) => {
      clearUnread(chatId);

      // NOTE: the list is keyed ['chat-list', userId] — a bare ['chat-list']
      // write would not match it. Update every matching cache entry.
      const prev = queryClient.getQueriesData({ queryKey: ['chat-list'] });
      queryClient.setQueriesData({ queryKey: ['chat-list'] }, (old: any) => {
        if (!Array.isArray(old)) return old;
        return old.map((c: any) =>
          c._id === chatId ? { ...c, unreadCount: 0 } : c,
        );
      });

      // Tell the other side straight away so their ticks turn read.
      try {
        socket?.emit('message:read', { chatId, userId: user?.id });
      } catch (err) {
        console.warn('[useMarkRead] socket emit failed:', err);
      }

      return { prev };
    },
    onError: (_err, _chatId, ctx: any) => {
      ctx?.prev?.forEach(([key, data]: [any, any]) =>
        queryClient.setQueryData(key, data),
      );
    },
    onSettled: (_data, _err, chatId) => {
      queryClient.invalidateQueries({ queryKey: ['chat-list'] });
      queryClient.invalidateQueries({ queryKey: ['notificationsCount', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['chat-messages', chatId] });
    },
  });
}

// ─── Find or Create Chat ──────────────────────────────────────────────────────

export function useFindOrCreateChat() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ otherUserId, jobId }: { otherUserId: string; jobId?: string }) =>
      findOrCreateChat(otherUserId, jobId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-list'] });
    },
  });
}

// ─── Pinned Job Bar ───────────────────────────────────────────────────────────

export function useAssignedJob(chatId: string | null) {
  return useQuery({
    queryKey: ['assigned-job', chatId],
    queryFn: () => getAssignedJob(chatId!),
    enabled: !!chatId,
    staleTime: 15_000,
    refetchOnMount: true,
  });
}

export function useAssignJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ chatId, jobId, freelancerId }: { chatId: string; jobId: string; freelancerId: string }) =>
      assignJob(chatId, jobId, freelancerId),
    onSuccess: (_data, { chatId }) => {
      queryClient.invalidateQueries({ queryKey: ['assigned-job', chatId] });
      queryClient.invalidateQueries({ queryKey: ['chat-list'] });
    },
  });
}

// ─── Milestones ───────────────────────────────────────────────────────────────

export function useMilestones(jobId: string | null | undefined) {
  return useQuery({
    queryKey: ['milestones', jobId],
    queryFn: () => getMilestones(jobId!),
    enabled: !!jobId,
    staleTime: 15_000,
    refetchOnMount: true,
  });
}

export function useProposeMilestones() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: proposeMilestones,
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ['milestones', vars.jobId] });
      queryClient.invalidateQueries({ queryKey: ['chat-messages', vars.chatId] });
    },
  });
}

export function useApproveMilestone() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ milestoneId, chatId }: { milestoneId: string; chatId?: string }) =>
      approveMilestone(milestoneId, chatId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['milestones'] });
      queryClient.invalidateQueries({ queryKey: ['assigned-job'] });
    },
  });
}

export function useRequestRelease() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      milestoneId,
      description,
      attachments,
      chatId,
      jobId,
    }: {
      milestoneId: string;
      description: string;
      attachments: any[];
      chatId?: string;
      jobId?: string;
    }) => requestRelease(milestoneId, description, attachments, chatId),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ['milestones', vars.jobId] });
    },
  });
}

export function useApproveRelease() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ milestoneId, chatId, jobId }: { milestoneId: string; chatId?: string; jobId?: string }) =>
      approveRelease(milestoneId, chatId),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ['milestones', vars.jobId] });
      queryClient.invalidateQueries({ queryKey: ['assigned-job'] });
      queryClient.invalidateQueries({ queryKey: ['chat-messages'] });
    },
  });
}

export function useRequestRevision() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      milestoneId,
      reason,
      chatId,
      jobId,
    }: {
      milestoneId: string;
      reason: string;
      chatId?: string;
      jobId?: string;
    }) => requestRevision(milestoneId, reason, chatId),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ['milestones', vars.jobId] });
    },
  });
}

// ─── Dispute ──────────────────────────────────────────────────────────────────

export function useCreateDispute() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createDispute,
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ['chat-messages', vars.chatId] });
      queryClient.invalidateQueries({ queryKey: ['assigned-job', vars.chatId] });
    },
  });
}

// ─── Reviews ─────────────────────────────────────────────────────────────────

export function useJobReview(jobId: string | null | undefined) {
  return useQuery({
    queryKey: ['job-review', jobId],
    queryFn: () => getJobReview(jobId!),
    enabled: !!jobId,
    staleTime: 60_000,
  });
}

export function useSubmitReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: submitReview,
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ['job-review', vars.jobId] });
    },
  });
}

// ─── File Upload ──────────────────────────────────────────────────────────────

export function useUploadChatFile() {
  return useMutation({
    mutationFn: (formData: FormData) => uploadChatFile(formData),
  });
}

// ─── Unread Count (for tab badge) ─────────────────────────────────────────────

export function useUnreadCount() {
  return useQuery({
    queryKey: ['unread-count'],
    queryFn: getUnreadMessageCount,
    staleTime: 60_000,
    refetchInterval: 60_000,
  });
}

// ─── Chat Files ───────────────────────────────────────────────────────────────

export function useChatFiles(chatId: string | null) {
  return useQuery({
    queryKey: ['chat-files', chatId],
    queryFn: () => getChatFiles(chatId!),
    enabled: !!chatId,
    staleTime: 30_000,
  });
}

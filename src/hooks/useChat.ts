/**
 * VertoWork Mobile — Chat React Query Hooks
 * All data fetching hooks with caching, background polling, and optimistic updates.
 */
import { useCallback, useEffect } from 'react';
import {
  useQuery,
  useMutation,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import {
  getChatList,
  getChatMessages,
  sendMessage,
  editChatMessage,
  deleteChatMessage,
  pinChatMessage,
  sendAutoMessage,
  markMessagesRead,
  findOrCreateChat,
  getAssignedJob,
  assignJob,
  assignJobToFreelancer,
  getEscrowStatus,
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
import { useActingUserId } from './useAccount';
import { markAllNotificationsAsRead } from '../api/profileApi';
import { newClientMsgId, upsertMessage } from '../utils/chatMessages';

// ─── Conversation List ────────────────────────────────────────────────────────

export function useChatList() {
  // Agency mode: the agency's shared inbox.
  const me = useActingUserId();
  const live = useChatStore(s => s.isConnected);
  return useQuery({
    queryKey: ['chat-list', me],
    queryFn: () => getChatList(me),
    enabled: !!me,
    staleTime: 30_000,
    // The socket refreshes this at once; polling only covers a lost connection.
    refetchInterval: live ? 5 * 60_000 : 30_000,
    refetchOnWindowFocus: true,
    refetchOnMount: true,
  });
}

// ─── Messages ─────────────────────────────────────────────────────────────────

const messagesKey = (chatId: string) => ['chat-messages', chatId];

type MessagesCache = { messages: any[]; isFrozen: boolean; isAssigned: boolean };

/** Apply a change to a chat's cached messages. */
function updateMessages(
  queryClient: QueryClient,
  chatId: string,
  recipe: (messages: any[]) => any[],
) {
  queryClient.setQueryData<MessagesCache>(messagesKey(chatId), old => ({
    ...(old || { isFrozen: false, isAssigned: false }),
    messages: recipe(old?.messages || []),
  }));
}

export function useChatMessages(chatId: string | null) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ['chat-messages', chatId],
    queryFn: async () => {
      const data = await getChatMessages(chatId!);
      // A refetch must not wipe bubbles the server doesn't have yet.
      const cached = queryClient.getQueryData<MessagesCache>(messagesKey(chatId!));
      const unsent = (cached?.messages || []).filter(
        m =>
          (m.deliveryStatus === 'sending' || m.deliveryStatus === 'failed') &&
          !data.messages.some((s: any) => s.clientMsgId && s.clientMsgId === m.clientMsgId),
      );
      return { ...data, messages: [...data.messages, ...unsent] };
    },
    enabled: !!chatId,
    staleTime: 10_000,
    refetchOnMount: true,
  });
}

// ─── Send Message ─────────────────────────────────────────────────────────────

/** Why the server refused a message (restricted / blocked / suspended / frozen). */
export interface SendRefusal {
  error: string;
  blocked?: boolean;
  frozen?: boolean;
}

// Sends go out one after another per chat, so they keep their order, without
// ever locking the composer: the next message can be typed and sent at once.
const sendQueues = new Map<string, Promise<unknown>>();

/**
 * Same flow as the website: optimistic bubble flagged "sending", POST with a
 * clientMsgId, then the stored message replaces it. The server delivers it to
 * the other side itself, so nothing is relayed over the socket from here.
 */
export function useSendMessage() {
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const me = useActingUserId();
  // Agency mode: the agency sends, and the message names the team member
  // (the server records the same; website ChatWindow teamMemberName).
  const teamMember = me && user?.id && me !== user.id ? { senderName: user.name || '', senderUserId: user.id } : null;

  return useCallback(
    (
      chatId: string,
      fields: Partial<ChatMessage>,
      onRefused?: (refusal: SendRefusal) => void,
      /** The server answered but did not store the message: its reason, if it gave one. */
      onFailed?: (reason: string) => void,
    ): Promise<void> => {
      // A retry passes the failed bubble back in: it keeps its clientMsgId, so
      // the server stores it once even if the first attempt did land.
      const message: any = {
        clientMsgId: newClientMsgId(me),
        senderId: me,
        messageType: 'text',
        fileUrl: '',
        fileName: '',
        readBy: [me],
        ...(teamMember || {}),
        timestamp: new Date().toISOString(),
        ...fields,
      };
      updateMessages(queryClient, chatId, list =>
        upsertMessage(list, { ...message, deliveryStatus: 'sending' }),
      );
      const markFailed = () =>
        updateMessages(queryClient, chatId, list =>
          upsertMessage(list, { ...message, deliveryStatus: 'failed' }),
        );

      const post = async () => {
        let data: any;
        try {
          data = await sendMessage(chatId, message);
        } catch (err: any) {
          // Refusals come back as 4xx with a JSON body. Only a missing response is a failed send.
          data = err?.data;
          if (!data || typeof data !== 'object') return markFailed();
          // 403: e.g. an agency member without "Message clients".
          if (err?.status === 403 && data.error) data = { ...data, restricted: true };
        }
        if (data.restricted || data.blocked || data.suspended || data.frozen) {
          // Pull the rejected bubble back off screen.
          updateMessages(queryClient, chatId, list =>
            list.filter(m => m.clientMsgId !== message.clientMsgId),
          );
          onRefused?.({ error: data.error || 'This message could not be sent.', blocked: data.blocked, frozen: data.frozen });
          return;
        }
        if (!data.success) {
          markFailed();
          // A 4xx without restricted/blocked flags (validation, too long, ...):
          // the bubble alone doesn't say why, so pass the server's reason on.
          const reason = data.message || data.error;
          if (typeof reason === 'string' && reason.trim()) onFailed?.(reason);
          return;
        }
        const stored = {
          ...message,
          ...(data.message || {}),
          _id: String(data.message?._id ?? data.messageId),
          deliveryStatus: 'sent',
        };
        updateMessages(queryClient, chatId, list => upsertMessage(list, stored));
        queryClient.invalidateQueries({ queryKey: ['chat-list'] });
      };

      const queued = (sendQueues.get(chatId) || Promise.resolve()).then(post, post);
      sendQueues.set(chatId, queued);
      return queued;
    },
    [queryClient, me, teamMember?.senderUserId, teamMember?.senderName],
  );
}

// ─── Edit / Delete / Pin ──────────────────────────────────────────────────────

export function useMessageActions(chatId: string) {
  const queryClient = useQueryClient();
  const patchMessage = useCallback(
    (messageId: string, patch: any) =>
      updateMessages(queryClient, chatId, list =>
        list.map(m => (String(m._id) === String(messageId) ? { ...m, ...patch } : m)),
      ),
    [queryClient, chatId],
  );
  const refreshPreview = useCallback(
    () => queryClient.invalidateQueries({ queryKey: ['chat-list'] }),
    [queryClient],
  );

  const edit = useCallback(
    async (msg: any, content: string) => {
      const before = { content: msg.content, text: msg.text, editedAt: msg.editedAt };
      patchMessage(msg._id, {
        content,
        ...(msg.text !== undefined ? { text: content } : {}),
        editedAt: new Date().toISOString(),
      });
      try {
        const saved = await editChatMessage(chatId, msg._id, content);
        if (saved) updateMessages(queryClient, chatId, list => upsertMessage(list, saved));
        refreshPreview();
      } catch (err) {
        patchMessage(msg._id, before);
        throw err;
      }
    },
    [chatId, patchMessage, queryClient, refreshPreview],
  );

  const remove = useCallback(
    async (msg: any) => {
      const saved = await deleteChatMessage(chatId, msg._id);
      if (saved) updateMessages(queryClient, chatId, list => upsertMessage(list, saved));
      refreshPreview();
    },
    [chatId, queryClient, refreshPreview],
  );

  const togglePin = useCallback(
    async (msg: any) => {
      const pinned = !msg.pinned;
      patchMessage(msg._id, { pinned });
      try {
        await pinChatMessage(chatId, msg._id, pinned);
      } catch (err) {
        patchMessage(msg._id, { pinned: !pinned });
        throw err;
      }
    },
    [chatId, patchMessage],
  );

  /** Takes a bubble that never reached the server off screen (it has no _id). */
  const discard = useCallback(
    (msg: any) =>
      updateMessages(queryClient, chatId, list => list.filter(m => m.clientMsgId !== msg.clientMsgId)),
    [chatId, queryClient],
  );

  return { edit, remove, togglePin, discard };
}

// ─── Mark Read ────────────────────────────────────────────────────────────────

export function useMarkRead(peerId?: string) {
  const { user } = useAuthStore();
  const me = useActingUserId();
  const { clearUnread, socket } = useChatStore();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (chatId: string) => {
      await markMessagesRead(chatId, me);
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
        socket?.emit('message:read', { chatId, userId: me, toUserId: peerId });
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
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-list'] });
      queryClient.invalidateQueries({ queryKey: ['notificationsCount', user?.id] });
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
    // Every time the chat opens: a job assigned a moment ago must show its
    // Milestones button, not a cached "not assigned".
    refetchOnMount: 'always',
  });
}

export function useAssignJob() {
  const queryClient = useQueryClient();
  return useMutation({
    // Assign the job itself, then record it on the chat (one retry). The chat
    // call alone leaves the job unassigned.
    mutationFn: async ({ chatId, jobId, freelancerId }: { chatId: string; jobId: string; freelancerId: string }) => {
      await assignJobToFreelancer(jobId, freelancerId);
      try {
        await assignJob(chatId, jobId, freelancerId);
      } catch {
        try {
          await assignJob(chatId, jobId, freelancerId);
        } catch {
          throw new Error("Job assigned, but the chat didn't update. Please refresh.");
        }
      }
    },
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
      queryClient.invalidateQueries({ queryKey: ['my-disputes', vars.chatId] });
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

// ─── Escrow ───────────────────────────────────────────────────────────────────

export function useEscrowStatus(jobId: string | null | undefined) {
  return useQuery({
    queryKey: ['escrow-status', jobId],
    queryFn: () => getEscrowStatus(jobId!),
    enabled: !!jobId,
    staleTime: 15_000,
  });
}

// ─── System intro ─────────────────────────────────────────────────────────────

export function useAutoIntroMessage(chatId: string | null, jobId?: string | null) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!chatId || !jobId) return;
    sendAutoMessage(chatId, jobId)
      .then(data => {
        if (data?.sent && data.message) {
          updateMessages(queryClient, chatId, list => upsertMessage(list, data.message));
        }
      })
      .catch(() => {/* the intro is optional */});
  }, [chatId, jobId, queryClient]);
}

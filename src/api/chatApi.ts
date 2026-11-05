/**
 * VertoWork Mobile — Chat API Layer
 * Mirrors the website's chat API calls. All calls reuse existing backend APIs.
 */
import axiosInstance from './axiosInstance';
import { useAuthStore } from '../store/authStore';
import { API_BASE_URL } from '../config/env';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ChatParticipant {
  _id: string;
  name: string;
  role: string;
  email: string;
  title: string;
  location: string;
  profileImage: string;
}

export interface ChatConversation {
  _id: string;
  participants: string[];
  participantDetails: ChatParticipant[];
  messages: ChatMessage[];
  lastMessage?: string;
  lastMessageAt?: string;
  jobTitle?: string;
  jobStatus?: string;
  isAssigned?: boolean;
  unreadCount?: number;
  assignedJob?: {
    jobId: string;
    freelancerId: string;
    assignedAt: string;
  };
  status?: string; // 'active' | 'disputed'
}

export interface ChatMessage {
  _id: string;
  /** Client-generated id used to de-duplicate optimistic sends and retries. */
  clientMsgId?: string;
  /** "sending" while the POST is in flight, "failed" if it never landed. */
  deliveryStatus?: 'sending' | 'sent' | 'failed';
  senderId: string;
  receiverId?: string;
  content: string;
  messageType: 'text' | 'file' | 'image' | 'job_share' | 'system' | 'system_intro' | 'scheduled_call';
  scheduledCallId?: string;
  pinned?: boolean;
  pinnedAt?: string;
  pinnedBy?: string;
  /** Set when the sender edited it (within 5 minutes of sending). */
  editedAt?: string;
  /** Set when the sender deleted it for everyone; content and file are gone. */
  deletedAt?: string;
  /** Agency messages: the team member who wrote it. */
  senderName?: string;
  timestamp: string;
  readBy?: string[];
  fileUrl?: string;
  fileName?: string;
  fileType?: string;
  jobId?: string;
  jobDetails?: any;
  isSystemMessage?: boolean;
  senderRole?: string;
}

export interface PinnedJob {
  jobId: string;
  jobTitle: string;
  jobStatus?: string;
  jobCurrency: string;
  jobBudget: number;
  paymentStatus?: string;
  paymentOption?: string;
  clientId?: string;
  assigned: boolean;
}

export interface Milestone {
  _id: string;
  jobId: string;
  clientId: string;
  freelancerId: string;
  title: string;
  description: string;
  amount: number;
  currency: string;
  deadline?: string;
  orderIndex: number;
  proposedBy: 'freelancer' | 'client';
  status: 'proposed' | 'active' | 'locked' | 'submitted' | 'revision' | 'released';
  latestRequest?: {
    _id: string;
    description: string;
    attachments: any[];
    status: 'pending' | 'approved' | 'rejected';
    submittedAt: string;
  } | null;
}

export interface EscrowStatus {
  deposited: number;
  released: number;
  remaining: number;
  status: string;
  funded?: boolean;
  needsDeposit?: boolean;
  depositAmount?: number;
}

// ─── Conversation List ────────────────────────────────────────────────────────

export const getChatList = async (userId: string): Promise<ChatConversation[]> => {
  const res = await axiosInstance.get('/api/chat/list', { params: { userId } });
  return res.data.chats || [];
};

// ─── Messages ─────────────────────────────────────────────────────────────────

export const getChatMessages = async (chatId: string): Promise<{
  messages: ChatMessage[];
  isFrozen: boolean;
  isAssigned: boolean;
}> => {
  const res = await axiosInstance.get('/api/chat/messages', { params: { chatId } });
  return {
    messages: res.data.messages || [],
    isFrozen: res.data.isFrozen || false,
    isAssigned: res.data.isAssigned || false,
  };
};

export const sendMessage = async (
  chatId: string,
  message: Partial<ChatMessage>,
): Promise<{ success?: boolean; messageId?: string; message?: ChatMessage }> => {
  const res = await axiosInstance.post('/api/chat/messages', { chatId, message });
  return res.data;
};

/** Edit my own text message (server rule: 5 minutes, not in a frozen chat). */
export const editChatMessage = async (chatId: string, messageId: string, content: string): Promise<ChatMessage> => {
  const res = await axiosInstance.patch(`/api/chat/messages/${messageId}`, { chatId, content });
  return res.data.message;
};

/** Delete my own message for everyone (server rule: 5 minutes, not in a frozen chat). */
export const deleteChatMessage = async (chatId: string, messageId: string): Promise<ChatMessage> => {
  const res = await axiosInstance.delete(`/api/chat/messages/${messageId}`, { params: { chatId } });
  return res.data.message;
};

export const pinChatMessage = async (chatId: string, messageId: string, pinned: boolean): Promise<void> => {
  await axiosInstance.post('/api/chat/pin-message', { chatId, messageId, pinned });
};

/** Posts the job's system intro once per chat; the server ignores repeats. */
export const sendAutoMessage = async (chatId: string, jobId: string): Promise<{ sent?: boolean; message?: ChatMessage }> => {
  const res = await axiosInstance.post('/api/chat/auto-message', { chatId, jobId });
  return res.data;
};

export const markMessagesRead = async (chatId: string, userId: string): Promise<void> => {
  await axiosInstance.patch('/api/chat/messages', { chatId, userId });
};

// ─── Find / Create Chat ───────────────────────────────────────────────────────

export const findOrCreateChat = async (
  otherUserId: string,
  jobId?: string
): Promise<{ chatId: string; chat: any; created: boolean }> => {
  const res = await axiosInstance.post('/api/chat/with-user', { otherUserId, jobId });
  return res.data;
};

// ─── Assigned Job (Pinned Job Bar) ────────────────────────────────────────────

export const getAssignedJob = async (chatId: string): Promise<{
  assigned: boolean;
  pinnedJob: PinnedJob | null;
}> => {
  const res = await axiosInstance.get('/api/chat/assign-job', { params: { chatId } });
  return res.data;
};

/** Records the assignment on the chat only. The job itself is assigned by assignJobToFreelancer. */
export const assignJob = async (chatId: string, jobId: string, freelancerId: string): Promise<void> => {
  await axiosInstance.post('/api/chat/assign-job', { chatId, jobId, freelancerId });
};

/**
 * Assigns the job itself. A 402 { code: "ESCROW_NOT_FUNDED", paymentStatus }
 * means the escrow must be funded first.
 */
export const assignJobToFreelancer = async (jobId: string, freelancerId: string): Promise<void> => {
  await axiosInstance.post('/api/client/jobs/current', { jobId, freelancerId });
};

// ─── Milestones ───────────────────────────────────────────────────────────────

export const getMilestones = async (jobId: string): Promise<Milestone[]> => {
  const res = await axiosInstance.get('/api/milestones', { params: { jobId } });
  return res.data.milestones || [];
};

export const proposeMilestones = async (body: {
  jobId: string;
  milestones: Array<{ title: string; description: string; amount: number; deadline?: string }>;
  chatId: string;
  proposedBy: 'freelancer' | 'client';
}): Promise<void> => {
  await axiosInstance.post('/api/milestones', body);
};

export const approveMilestone = async (milestoneId: string, chatId?: string): Promise<{ message: string }> => {
  const res = await axiosInstance.post(`/api/milestones/${milestoneId}/approve`, { chatId });
  return res.data;
};

export const requestRelease = async (
  milestoneId: string,
  description: string,
  attachments: any[],
  chatId?: string
): Promise<void> => {
  await axiosInstance.post(`/api/milestones/${milestoneId}/request-release`, {
    description,
    attachments,
    chatId,
  });
};

export const approveRelease = async (
  milestoneId: string,
  chatId?: string
): Promise<{ freelancerCredit: number; jobCompleted: boolean; message: string }> => {
  const res = await axiosInstance.post(`/api/milestones/${milestoneId}/approve-release`, { chatId });
  return res.data;
};

export const requestRevision = async (
  milestoneId: string,
  reason: string,
  chatId?: string
): Promise<void> => {
  await axiosInstance.post(`/api/milestones/${milestoneId}/request-revision`, { reason, chatId });
};

// ─── Escrow Balance ───────────────────────────────────────────────────────────

export const getEscrowStatus = async (jobId: string): Promise<EscrowStatus | null> => {
  const res = await axiosInstance.get(`/api/jobs/${jobId}/escrow-status`);
  return res.data?.success ? res.data.escrow : null;
};

/** Razorpay order for funding an existing job's escrow. */
export const createEscrowOrder = async (jobId: string): Promise<any> => {
  const res = await axiosInstance.post('/api/jobs/payment/escrow/create', { jobId });
  return res.data;
};

export const verifyEscrowPayment = async (body: {
  jobId: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<any> => {
  const res = await axiosInstance.post('/api/jobs/payment/escrow/verify', body);
  return res.data;
};

// ─── Disputes ────────────────────────────────────────────────────────────────

export const getMyDisputes = async (chatId: string): Promise<any[]> => {
  const res = await axiosInstance.get('/api/disputes/my', { params: { chatId } });
  return res.data?.data || [];
};

export const getDispute = async (disputeId: string): Promise<any> => {
  const res = await axiosInstance.get(`/api/disputes/${disputeId}`);
  return res.data?.data;
};

export const respondToDispute = async (
  disputeId: string,
  body: { description: string; additionalNotes: string; mediaFiles: unknown[] },
): Promise<void> => {
  await axiosInstance.post(`/api/disputes/${disputeId}/respond`, body);
};

/** Multipart evidence upload. Resolves to { fileUrl, fileName }. */
export const uploadDisputeFile = async (
  file: { uri: string; name: string; type: string },
  jobId?: string | null,
): Promise<{ fileUrl: string; fileName: string }> => {
  const formData = new FormData();
  formData.append('file', { uri: file.uri, name: file.name, type: file.type || 'application/octet-stream' } as any);
  if (jobId) formData.append('jobId', jobId);
  const token = useAuthStore.getState().token;
  const res = await fetch(`${API_BASE_URL}/api/disputes/upload`, {
    method: 'POST',
    body: formData as any,
    headers: {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.fileUrl) throw new Error(data.error || 'Upload failed');
  return data;
};

// ─── Proposals ────────────────────────────────────────────────────────────────

export const getChatProposals = async (params: {
  jobId?: string;
  freelancerId?: string;
}): Promise<{ proposals: any[]; summary?: { total: number; avgBid: number } }> => {
  const res = await axiosInstance.get('/api/proposals', { params });
  return { proposals: res.data?.proposals || [], summary: res.data?.summary };
};

// ─── Chat Requests ────────────────────────────────────────────────────────────

export interface PendingRequest {
  _id: string;
  /** The sender's email (the server swaps the id for it). */
  fromUserId: string;
  toUserId: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
}

export const getChatRequests = async (userId: string): Promise<PendingRequest[]> => {
  const res = await axiosInstance.get('/api/chat-request', { params: { userId } });
  return res.data?.requests || [];
};

export const sendChatRequest = async (toUserId: string): Promise<{ requestId?: string; message?: string }> => {
  const res = await axiosInstance.post('/api/chat-request', { toUserId });
  return res.data;
};

export const acceptChatRequest = async (requestId: string): Promise<{ chatId?: string; fromUserId?: string }> => {
  const res = await axiosInstance.post('/api/chat-request/accept', { requestId });
  return res.data;
};

export const createDispute = async (body: {
  chatId: string;
  jobId: string;
  milestoneId?: string;
  clientId: string;
  freelancerId: string;
  raisedBy: 'client' | 'freelancer';
  disputeType: string;
  title: string;
  description: string;
  resolution: string;
  partialAmount?: number;
  additionalNotes?: string;
  escrowAmount?: number;
}): Promise<{ disputeId: string }> => {
  const res = await axiosInstance.post('/api/disputes', body);
  return res.data;
};

// ─── Reviews ─────────────────────────────────────────────────────────────────

export const submitReview = async (body: {
  jobId: string;
  rating: number;
  comment: string;
  reviewedUserId: string;
}): Promise<void> => {
  await axiosInstance.post(`/api/jobs/${body.jobId}/review`, body);
};

export const getJobReview = async (jobId: string): Promise<{
  hasReviewed: boolean;
  review: any | null;
}> => {
  try {
    const res = await axiosInstance.get(`/api/jobs/${jobId}/review`);
    return res.data;
  } catch {
    return { hasReviewed: false, review: null };
  }
};

// ─── File Upload ──────────────────────────────────────────────────────────────

export const uploadChatFile = async (
  formData: FormData
): Promise<{ url: string; fileName: string; fileType: string }> => {
  const token = useAuthStore.getState().token;
  const res = await fetch(`${API_BASE_URL}/api/chat/upload`, {
    method: 'POST',
    body: formData as any,
    headers: {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw {
      response: {
        data: {
          error: errData.error || `Upload failed with status ${res.status}`
        }
      }
    };
  }

  const data = await res.json();
  // Map return values to expected types
  return {
    url: data.fileUrl || data.url,
    fileName: data.fileName,
    fileType: data.fileType,
  } as any;
};

// ─── Unread Count ─────────────────────────────────────────────────────────────

export const getUnreadMessageCount = async (): Promise<number> => {
  try {
    const res = await axiosInstance.get('/api/notifications/unread-count');
    return res.data.count || 0;
  } catch {
    return 0;
  }
};

// ─── Chat File Attachments ────────────────────────────────────────────────────

export const getChatFiles = async (chatId: string): Promise<any[]> => {
  try {
    const res = await axiosInstance.get('/api/chat/files', { params: { chatId } });
    return res.data.files || [];
  } catch {
    return [];
  }
};

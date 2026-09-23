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
  senderId: string;
  receiverId?: string;
  content: string;
  messageType: 'text' | 'file' | 'image' | 'job_share' | 'system' | 'system_intro';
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

export interface EscrowBalance {
  deposited: number;
  released: number;
  held: number;
  currency: string;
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

export const sendMessage = async (chatId: string, message: Partial<ChatMessage>): Promise<{ messageId: string }> => {
  const res = await axiosInstance.post('/api/chat/messages', { chatId, message });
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

export const assignJob = async (chatId: string, jobId: string, freelancerId: string): Promise<void> => {
  await axiosInstance.post('/api/chat/assign-job', { chatId, jobId, freelancerId });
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

export const getEscrowBalance = async (
  jobId: string,
  currency = 'INR',
): Promise<EscrowBalance> => {
  // Website route: GET /api/jobs/[id]/escrow-status
  //   -> { success, escrow: { deposited, released, remaining, status } }
  const res = await axiosInstance.get(`/api/jobs/${jobId}/escrow-status`);
  const e = res.data?.escrow ?? {};
  return {
    deposited: e.deposited ?? 0,
    released: e.released ?? 0,
    held: e.remaining ?? 0,
    currency,
  };
};

// ─── Disputes ────────────────────────────────────────────────────────────────

export const getMyDisputes = async (): Promise<any[]> => {
  const res = await axiosInstance.get('/api/disputes/my');
  return res.data.disputes || [];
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

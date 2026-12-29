/**
 * VertoWork Mobile — Profile API
 * Mirrors web project's src/app/api/profileApi.ts
 * Uses axiosInstance (with JWT auto-attach) instead of fetch
 */
import axiosInstance from './axiosInstance';

// ── Types ──────────────────────────────────────────────────────
export interface ResumeVideoItem {
  id: string;
  url: string;
  title?: string;
  thumbnail?: string;
  uploadedAt?: string;
}

// ── Freelancer Profile ─────────────────────────────────────────

export const getFreelancerProfileDetails = async (userId: string) => {
  const res = await axiosInstance.get(`/api/freelancer/profile?userId=${userId}`);
  return res.data;
};

export const getFreelancerProfile = async (filters?: {
  title?: string;
  skills?: string[];
  minRate?: number;
  maxRate?: number;
}) => {
  const params: Record<string, string> = {};
  if (filters?.title) params.title = filters.title;
  if (filters?.skills?.length) params.skills = filters.skills.join(',');
  if (filters?.minRate) params.minRate = String(filters.minRate);
  if (filters?.maxRate) params.maxRate = String(filters.maxRate);
  const res = await axiosInstance.get('/api/freelancer/profile', {params});
  return res.data;
};

export const updateFreelancerProfile = async (data: any) => {
  const res = await axiosInstance.post('/api/freelancer/profile', data);
  return res.data;
};

export const getAllFreelancerCategories = async () => {
  const res = await axiosInstance.get('/api/freelancer/categories');
  return res.data;
};

// ── Freelancer Membership ──────────────────────────────────────

export const getFreelancerMembershipPlan = async () => {
  const res = await axiosInstance.get('/api/freelancer/membership/plan');
  return res.data;
};

export const getFreelancerMembershipStatus = async () => {
  const res = await axiosInstance.get('/api/freelancer/membership/status');
  return res.data;
};

export const getFreelancerPlans = async () => {
  const res = await axiosInstance.get('/api/freelancer/plans');
  return res.data;
};

// ── Freelancer Activity ────────────────────────────────────────

export const getFreelancerActivity = async () => {
  const res = await axiosInstance.get('/api/client/freelancer-activity');
  return res.data;
};

// ── Freelancer Jobs ────────────────────────────────────────────

export const getAllFreelancerProfiles = async (params: {
  page?: number;
  limit?: number;
  search?: string;
  skills?: string[];
  minRate?: number;
  maxRate?: number;
  location?: string;
} = {}) => {
  const query: Record<string, string> = {};
  if (params.page) query.page = params.page.toString();
  if (params.limit) query.limit = params.limit.toString();
  if (params.search) query.search = params.search;
  if (params.skills?.length) query.skills = params.skills.join(',');
  if (params.minRate) query.minRate = params.minRate.toString();
  if (params.maxRate) query.maxRate = params.maxRate.toString();
  if (params.location) query.location = params.location;
  const res = await axiosInstance.get('/api/freelancer/profile', {params: query});
  return res.data;
};

export const saveJob = async ({jobId, freelancerId}: {jobId: string; freelancerId: string}) => {
  const res = await axiosInstance.post('/api/freelancer/jobs/save', {jobId, freelancerId});
  return res.data;
};

export const unsaveJob = async ({jobId, freelancerId}: {jobId: string; freelancerId: string}) => {
  const res = await axiosInstance.delete('/api/freelancer/jobs/save', {
    data: {jobId, freelancerId},
  });
  return res.data;
};

export const getSavedJobs = async () => {
  const res = await axiosInstance.get('/api/freelancer/jobs/save');
  return res.data;
};

export const getProposals = async ({jobId, freelancerId}: {jobId?: string; freelancerId?: string}) => {
  const params: Record<string, string> = {};
  if (jobId) params.jobId = jobId;
  if (freelancerId) params.freelancerId = freelancerId;
  const res = await axiosInstance.get('/api/proposals', {params});
  return res.data;
};

/**
 * Shortlist / unshortlist a proposal.
 * Website contract: PATCH /api/proposals/:id  { action: 'shortlist' | 'unshortlist' }
 * -> proposal.status becomes 'shortlisted' | 'pending'
 */
export const setProposalShortlist = async ({
  proposalId,
  action,
}: {
  proposalId: string;
  action: 'shortlist' | 'unshortlist';
}) => {
  const res = await axiosInstance.patch(`/api/proposals/${proposalId}`, {action});
  return res.data;
};

export const getMyProposals = async () => {
  const res = await axiosInstance.get('/api/proposals?myProposals=true&limit=1000');
  return res.data;
};


// ── Job Invites ────────────────────────────────────────────────

export const sendInviteJobs = async ({jobId, data}: {jobId: string; data: any}) => {
  const res = await axiosInstance.post(`/api/jobs/${jobId}/invites`, data);
  return res.data;
};

export const getJobInvites = async (jobId: string) => {
  const res = await axiosInstance.get(`/api/jobs/${jobId}/invites`);
  return res.data;
};

// ── Client Jobs ────────────────────────────────────────────────

export const getCurrentJobs = async (businessId?: string) => {
  const params: Record<string, string> = {};
  if (businessId) params.businessId = businessId;
  const res = await axiosInstance.get('/api/client/jobs/current', {params});
  return res.data;
};

export const getClientDrafts = async (businessId?: string) => {
  const params: Record<string, string> = {};
  if (businessId) params.businessId = businessId;
  const res = await axiosInstance.get('/api/jobs/drafts', {params});
  return res.data;
};

export const deleteClientDraft = async (draftId: string) => {
  const res = await axiosInstance.delete(`/api/jobs/drafts/${draftId}`);
  return res.data;
};

export const publishClientDraft = async (draftId: string) => {
  const res = await axiosInstance.patch(`/api/jobs/drafts/${draftId}`, {action: 'publish'});
  return res.data;
};

export const getClientCompletedJobs = async (page = 1, limit = 10, businessId?: string) => {
  const params: Record<string, string> = {
    page: String(page),
    limit: String(limit),
  };
  if (businessId) params.businessId = businessId;
  const res = await axiosInstance.get('/api/client/jobs/completed', {params});
  return res.data;
};

// ── Client Membership ──────────────────────────────────────────

export const getClientMembershipPlan = async () => {
  const res = await axiosInstance.get('/api/client/membership/plan');
  return res.data;
};

export const getClientMembershipStatus = async () => {
  const res = await axiosInstance.get('/api/client/membership/status');
  return res.data;
};

// ── Contacts ───────────────────────────────────────────────────

export const getContactsInfo = async ({userId}: {userId: string}) => {
  const res = await axiosInstance.get(`/api/contacts/${userId}`);
  return res.data;
};

export const ContactsInfoEdit = async ({userId, data}: {userId: string; data: any}) => {
  const res = await axiosInstance.put(`/api/contacts/${userId}`, data);
  return res.data;
};

// ── Client ↔ Freelancer Messaging ─────────────────────────────

export const clientSendMessage = async ({data}: {data: any}) => {
  const {fromUserId, toUserId} = data;
  const res = await axiosInstance.post('/api/client-send-message', {fromUserId, toUserId});
  return res.data;
};

// ── Resume Videos ──────────────────────────────────────────────

export const getResumeVideos = async (): Promise<{success: boolean; data: ResumeVideoItem[]}> => {
  const res = await axiosInstance.get('/api/resume-video');
  return res.data;
};

export const getResumeVideosByUserId = async (userId: string): Promise<{success: boolean; data: ResumeVideoItem[]}> => {
  console.log('[profileApi] getResumeVideosByUserId called with userId:', userId);
  try {
    const res = await axiosInstance.get('/api/resume-video', {params: {userId}});
    console.log('[profileApi] getResumeVideosByUserId API success:', JSON.stringify(res.data));
    return res.data;
  } catch (err) {
    console.error('[profileApi] getResumeVideosByUserId API error:', err);
    throw err;
  }
};

export const postResumeVideos = async (resumeVideos: ResumeVideoItem[], append?: boolean): Promise<{success: boolean; data: ResumeVideoItem[]}> => {
  const res = await axiosInstance.post('/api/resume-video', {resumeVideos, append});
  return res.data;
};

export const deleteResumeVideoById = async (videoId: string): Promise<{success: boolean}> => {
  const res = await axiosInstance.delete('/api/resume-video', {data: {videoId}});
  return res.data;
};

export const updateResumeVideoById = async (
  videoId: string,
  updatedData: Partial<ResumeVideoItem>,
): Promise<{success: boolean}> => {
  const res = await axiosInstance.put('/api/resume-video', {videoId, updatedData});
  return res.data;
};

// ── Freelancer Jobs & Insights ──────────────────────────────────
export const getFreelancerCurrentJobs = async (page = 1, limit = 10) => {
  const res = await axiosInstance.get(`/api/freelancer/jobs/current?page=${page}&limit=${limit}`);
  return res.data;
};

export const getFreelancerCompletedJobs = async (page = 1, limit = 10) => {
  const res = await axiosInstance.get(`/api/freelancer/jobs/completed?page=${page}&limit=${limit}`);
  return res.data;
};

export const getBidInsights = async (page = 1, limit = 10) => {
  const res = await axiosInstance.get(`/api/bid-insights?page=${page}&limit=${limit}`);
  return res.data;
};

// ── Freelancer Plans & Subscriptions ──────────────────────────

export const getFreelancerPlansAndInvoices = async () => {
  const [plansRes, invRes] = await Promise.all([
    axiosInstance.get('/api/freelancer/plans'),
    axiosInstance.get('/api/freelancer/plans/invoice'),
  ]);
  return {
    plansData: plansRes.data,
    invData: invRes.data,
  };
};

export const createPlanOrder = async (planKey: string, billingCycle: 'monthly' | 'yearly') => {
  const res = await axiosInstance.post('/api/freelancer/plans', {planKey, billingCycle});
  return res.data;
};

export const verifyPlanPayment = async (payload: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
  planKey: string;
  billingCycle: string;
}) => {
  const res = await axiosInstance.put('/api/freelancer/plans', payload);
  return res.data;
};

// ── Wallet APIs ────────────────────────────────────────────────

export const getWalletStatus = async () => {
  const res = await axiosInstance.get('/api/wallet/status');
  return res.data;
};

export const getWalletStats = async () => {
  const res = await axiosInstance.get('/api/payment-center/stats');
  return res.data;
};

export const getWalletTransactions = async (
  type: 'all' | 'credit' | 'debit' = 'all',
  limit = 50,
  viewMode = 'freelancer',
) => {
  const res = await axiosInstance.get(
    `/api/wallet/transactions?type=${type}&limit=${limit}&source=wallet&viewMode=${viewMode}`,
  );
  return res.data;
};

export const createWalletOrder = async (amount: number) => {
  const res = await axiosInstance.post('/api/wallet/create-order', {amount});
  return res.data;
};

export const verifyWalletPayment = async (payload: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
  amount: number;
  paymentMethod: string;
}) => {
  const res = await axiosInstance.post('/api/wallet/verify', payload);
  return res.data;
};

export const getEarningsDashboard = async () => {
  // Mirrors the website's EarningsDashboard: GET /api/payment-center/stats -> data.stats
  const res = await axiosInstance.get('/api/payment-center/stats');
  if (!res.data?.success) throw new Error('Failed to fetch stats');
  return res.data.stats;
};

// ── Notification APIs ──────────────────────────────────────────
export const getNotifications = async (limit = 20, skip = 0) => {
  const res = await axiosInstance.get(`/api/notifications?limit=${limit}&skip=${skip}`);
  return res.data;
};

export const getUnreadNotificationsCount = async () => {
  const res = await axiosInstance.get('/api/notifications/unread-count');
  return res.data;
};

export const markNotificationAsRead = async (id: string) => {
  const res = await axiosInstance.patch(`/api/notifications/${id}`);
  return res.data;
};

export const markAllNotificationsAsRead = async (chatId?: string) => {
  const url = chatId ? `/api/notifications?chatId=${chatId}` : '/api/notifications';
  const res = await axiosInstance.put(url);
  return res.data;
};

export const deleteNotification = async (id: string) => {
  const res = await axiosInstance.delete(`/api/notifications/${id}`);
  return res.data;
};

// ── Web-aligned Search and Saved Jobs APIs ──────────────────────
export const getSavedJobsWeb = async () => {
  const res = await axiosInstance.get('/api/freelancer/saved-jobs');
  return res.data;
};

export const toggleSaveJobWeb = async (jobId: string) => {
  const res = await axiosInstance.post('/api/freelancer/saved-jobs', {jobId});
  return res.data;
};

export const browseJobs = async (params: {
  search?: string;
  category?: string;
  subCategory?: string;
  projectDuration?: string;
  sortBy?: string;
  page?: number;
  limit?: number;
}) => {
  const query: Record<string, string> = {};
  if (params.search) query.search = params.search;
  if (params.category) query.category = params.category;
  if (params.subCategory) query.subCategory = params.subCategory;
  if (params.projectDuration) query.projectDuration = params.projectDuration;
  if (params.sortBy) query.sortBy = params.sortBy;
  if (params.page) query.page = String(params.page);
  if (params.limit) query.limit = String(params.limit);

  const res = await axiosInstance.get('/api/jobs/browse', {params: query});
  return res.data;
};

// ── Freelancer Membership Bid Packs ──────────────────────────────
export const getFreelancerMembershipCatalog = async () => {
  const res = await axiosInstance.get('/api/freelancer/membership/catalog');
  return res.data;
};

export const createFreelancerMembershipOrder = async (bidsCount: number) => {
  const res = await axiosInstance.post('/api/freelancer/membership/create-order', {bidsCount});
  return res.data;
};

export const verifyFreelancerMembershipPayment = async (payload: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
  bidsCount: number;
}) => {
  const res = await axiosInstance.post('/api/freelancer/membership/verify', payload);
  return res.data;
};
// ── Client Saved Freelancers ──────────────────────────────────

export const getSavedFreelancers = async () => {
  const res = await axiosInstance.get('/api/client/saved-freelancers');
  return res.data;
};

export const saveFreelancer = async (freelancerId: string) => {
  const res = await axiosInstance.post('/api/client/saved-freelancers', { freelancerId });
  return res.data;
};

/** The server toggles: POST again removes a saved freelancer (there is no DELETE route). */
export const unsaveFreelancer = async (freelancerId: string) => {
  const res = await axiosInstance.post('/api/client/saved-freelancers', { freelancerId });
  return res.data;
};

// ── Post Job Draft Creation ──────────────────────────────────

export const createJobDraft = async (data: {
  title?: string;
  description?: string;
  category?: string;
  subCategory?: string;
  skills?: string[];
  budget?: number;
  projectDuration?: string;
  experienceLevel?: string;
  paymentOption?: 'pay_now' | 'pay_later' | 'pay_wallet';
}) => {
  const res = await axiosInstance.post('/api/jobs/drafts', data);
  return res.data;
};

export const updateJobDraft = async (draftId: string, data: any) => {
  const res = await axiosInstance.put(`/api/jobs/drafts/${draftId}`, data);
  return res.data;
};

// ── Job Payment ────────────────────────────────────────────────

/**
 * Job-posting payment. These mirror the website's post-page flow exactly.
 *
 * IMPORTANT: the job is CREATED BY the payment endpoint from the full job
 * payload — you do not pre-create a job and pass an id. `jobId` comes back in
 * the response and is what `verify` is called with.
 */
export interface JobPaymentPayload {
  title: string;
  description?: string;
  category: string;
  subCategory?: string;
  skills?: string[];
  budget: number;
  currency?: string;
  projectDuration?: string | null;
  experienceLevel?: string | null;
  attachments?: any[];
  questions?: any[];
  jobVisibility?: string;
  freelancerSource?: string;
  isFeatured?: boolean;
  payLater?: boolean;
  businessPageId?: string;
}

/** Whether a payment is required for the client's next job post. */
export const getJobPaymentStatus = async () => {
  const res = await axiosInstance.get('/api/jobs/payment/check');
  return res.data;
};

/** Creates the job + a Razorpay order. Returns orderId/amountInPaise/jobId/etc. */
export const createJobPaymentOrder = async (payload: JobPaymentPayload) => {
  const res = await axiosInstance.post('/api/jobs/payment/create', payload);
  return res.data;
};

export const verifyJobPayment = async (payload: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
  jobId: string;
}) => {
  const res = await axiosInstance.post('/api/jobs/payment/verify', payload);
  return res.data;
};

/** Creates the job and pays for it from the HireHub wallet. */
export const payJobFromWallet = async (payload: JobPaymentPayload) => {
  const res = await axiosInstance.post('/api/jobs/payment/wallet-pay', payload);
  return res.data;
};

export const getOpenClientJobs = async () => {
  const res = await axiosInstance.get('/api/client/jobs/current');
  return res.data;
};

// ── Withdrawals (website: services/api/withdrawals.ts) ─────────────
// Payout accounts (bank / UPI) and withdrawal requests. The amount leaves the
// wallet when requested; an admin pays it out (or rejects it and refunds).

export interface PayoutMethod {
  _id: string;
  type: 'bank' | 'upi';
  accountHolderName: string;
  accountNumberMasked: string;
  ifsc: string;
  bankName: string;
  branch: string;
  upiId: string;
  isPrimary: boolean;
  createdAt: string;
}

export interface Withdrawal {
  _id: string;
  amount: number;
  fee: number;
  netAmount: number;
  currency: string;
  status: 'pending' | 'paid' | 'rejected';
  reference: string | null;
  rejectionReason: string | null;
  method: {type: 'bank' | 'upi'; label: string};
  createdAt: string;
  processedAt: string | null;
}

export interface WithdrawalOverview {
  success: boolean;
  balance: number;
  rules: {minAmount: number; feePercent: number; maxPayoutMethods: number; currency: string};
  methods: PayoutMethod[];
  withdrawals: Withdrawal[];
  pending: boolean;
}

export type NewPayoutMethod =
  | {type: 'bank'; accountHolderName: string; accountNumber: string; confirmAccountNumber: string; ifsc: string}
  | {type: 'upi'; upiId: string; accountHolderName?: string};

export const getWithdrawalOverview = async (): Promise<WithdrawalOverview> => {
  const res = await axiosInstance.get('/api/withdrawals/overview');
  return res.data;
};

export const addPayoutMethod = async (body: NewPayoutMethod) => {
  const res = await axiosInstance.post('/api/withdrawals/methods', body);
  return res.data;
};

export const setPrimaryPayoutMethod = async (id: string) => {
  const res = await axiosInstance.post(`/api/withdrawals/methods/${encodeURIComponent(id)}/primary`);
  return res.data;
};

export const deletePayoutMethod = async (id: string) => {
  const res = await axiosInstance.delete(`/api/withdrawals/methods/${encodeURIComponent(id)}`);
  return res.data;
};

/** Never retried: a lost response must not withdraw twice. */
export const requestWithdrawal = async (body: {amount: number; payoutMethodId: string}) => {
  const res = await axiosInstance.post('/api/withdrawals', body);
  return res.data;
};

// ── Job invitations (website: freelancer-dashboard InvitationsSection) ──
/** A job a client invited the freelancer to. The client comes as initials only. */
export interface MyInvitation {
  _id: string;
  jobId: string;
  status: string;
  invitedAt: string | null;
  viewedAt: string | null;
  job: {
    title: string;
    description: string;
    budget: number | null;
    currency: string;
    skills: unknown[];
    jobType: string;
    projectDuration: string | null;
    open: boolean;
    postedAt: string | null;
  };
  client: {initials: string};
}

export const getMyInvitations = async (): Promise<{
  success: boolean;
  invitations: MyInvitation[];
  unseen: number;
}> => {
  const res = await axiosInstance.get('/api/freelancer/invitations');
  return res.data;
};

/** Opening the Invitations screen marks every invitation as seen. */
export const markInvitationsSeen = async () => {
  const res = await axiosInstance.post('/api/freelancer/invitations/seen');
  return res.data;
};

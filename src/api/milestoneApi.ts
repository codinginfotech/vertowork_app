import axiosInstance from './axiosInstance';

export interface MilestoneAttachment {
  url: string;
  name: string;
  type: string;
}

export interface Milestone {
  _id: string;
  title: string;
  description?: string;
  amount: number;
  deadline?: string | null;
  status:
    | 'proposed'
    | 'active'
    | 'locked'
    | 'submitted'
    | 'revision'
    | 'released'
    | 'cancelled'
    | 'pending_payment'
    | 'pending_acceptance';
  isExtra?: boolean;
  proposedBy: 'client' | 'freelancer';
  revisionReason?: string;
  latestRequest?: {
    _id: string;
    description: string;
    attachments?: MilestoneAttachment[];
    status: 'pending' | 'approved' | 'rejected';
  } | null;
}

// ── GET Milestones
export const getMilestones = async (jobId: string) => {
  const { data } = await axiosInstance.get(`/api/milestones?jobId=${jobId}`);
  if (!data.success) throw new Error(data.message || 'Failed to fetch milestones');
  return data.milestones as Milestone[];
};

// ── Propose Milestones
export const proposeMilestones = async (payload: {
  jobId: string;
  chatId: string;
  proposedBy: 'client' | 'freelancer';
  milestones: { title: string; amount: number }[];
}) => {
  const { data } = await axiosInstance.post('/api/milestones', payload);
  if (!data.success) throw new Error(data.message || 'Failed to propose milestones');
  return data;
};

// ── Client: Approve All Proposals
export const approveMilestoneProposals = async (firstMilestoneId: string, chatId: string) => {
  const { data } = await axiosInstance.post(`/api/milestones/${firstMilestoneId}/approve`, { chatId });
  if (!data.success) throw new Error(data.message || 'Failed to approve milestones');
  return data;
};

// ── Client: Reject Proposals
export const rejectMilestoneProposals = async (firstMilestoneId: string, reason: string, chatId: string) => {
  const { data } = await axiosInstance.post(`/api/milestones/${firstMilestoneId}/reject`, { reason, chatId });
  if (!data.success) throw new Error(data.message || 'Failed to reject milestones');
  return data;
};

// ── Freelancer: Request Release
export const requestMilestoneRelease = async (
  milestoneId: string,
  description: string,
  attachments: MilestoneAttachment[],
  chatId: string
) => {
  const { data } = await axiosInstance.post(`/api/milestones/${milestoneId}/request-release`, {
    description,
    attachments,
    chatId,
  });
  if (!data.success) throw new Error(data.message || 'Failed to request release');
  return data;
};

// ── Client: Approve Release
export const approveMilestoneRelease = async (milestoneId: string, chatId: string) => {
  const { data } = await axiosInstance.post(`/api/milestones/${milestoneId}/approve-release`, { chatId });
  if (!data.success) throw new Error(data.message || 'Failed to approve release');
  return data;
};

// ── Client: Request Revision
export const requestMilestoneRevision = async (milestoneId: string, reason: string, chatId: string) => {
  const { data } = await axiosInstance.post(`/api/milestones/${milestoneId}/request-revision`, { reason, chatId });
  if (!data.success) throw new Error(data.message || 'Failed to request revision');
  return data;
};

// ── Client: Add an extra milestone (reserves it and creates the payment order)
export const createExtraMilestone = async (body: {
  jobId: string;
  title: string;
  description: string;
  amount: number;
  deadline: string | null;
}) => {
  const { data } = await axiosInstance.post('/api/milestones/extra', body);
  if (data?.success === false) throw new Error(data.message || 'Could not create the milestone.');
  return data;
};

// ── Client: Confirm the extra milestone's escrow payment
export const verifyExtraMilestone = async (body: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
  milestoneId: string;
  chatId: string;
}) => {
  const { data } = await axiosInstance.post('/api/milestones/extra/verify', body);
  if (data?.success === false) throw new Error(data.message || 'Verification failed');
  return data;
};

// ── Freelancer: Accept or decline an extra milestone (declining refunds the client)
export const respondExtraMilestone = async (milestoneId: string, accept: boolean, chatId: string) => {
  const { data } = await axiosInstance.post(`/api/milestones/${milestoneId}/respond-extra`, { accept, chatId });
  if (data?.success === false) throw new Error(data.message || 'Could not update the milestone.');
  return data;
};

// ── Client: End the project; unspent escrow returns to the wallet
export const closeJobEarly = async (
  jobId: string,
  body: { reason: string; rating: number; review: string; chatId: string },
) => {
  const { data } = await axiosInstance.post(`/api/jobs/${jobId}/close-early`, body);
  if (data?.success === false) throw new Error(data.message || 'Could not close the project.');
  return data;
};

import axiosInstance from './axiosInstance';

export interface Milestone {
  _id: string;
  title: string;
  amount: number;
  status: 'proposed' | 'submitted' | 'revision' | 'released';
  proposedBy: 'client' | 'freelancer';
  submissionNotes?: string;
  revisionNotes?: string;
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
  attachments: string[],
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

/**
 * VertoWork Mobile — Profile Hooks
 * Mirrors web project's src/app/hook/useProfile.ts
 * Uses @tanstack/react-query for data fetching & caching
 */
import {useQuery, useMutation, useQueryClient, keepPreviousData} from '@tanstack/react-query';
import {
  getFreelancerProfile,
  updateFreelancerProfile,
  getFreelancerProfileDetails,
  getAllFreelancerCategories,
  getCurrentJobs,
  sendInviteJobs,
  getJobInvites,
  getFreelancerMembershipPlan,
  getFreelancerMembershipStatus,
  getFreelancerPlans,
  getClientMembershipPlan,
  getClientMembershipStatus,
  getFreelancerActivity,
  getAllFreelancerProfiles,
  clientSendMessage,
  saveJob,
  unsaveJob,
  getSavedJobs,
  getProposals,
  getClientDrafts,
  deleteClientDraft,
  publishClientDraft,
  getClientCompletedJobs,
  ContactsInfoEdit,
  setProposalShortlist,
  getContactsInfo,
  getResumeVideos,
  getResumeVideosByUserId,
  postResumeVideos,
  deleteResumeVideoById,
  updateResumeVideoById,
  getFreelancerCurrentJobs,
  getFreelancerCompletedJobs,
  getBidInsights,
  getSavedFreelancers,
  saveFreelancer,
  unsaveFreelancer,
  createJobDraft,
  updateJobDraft,
  getJobPaymentStatus,
  createJobPaymentOrder,
  verifyJobPayment,
  payJobFromWallet,
  getOpenClientJobs,
  type ResumeVideoItem,
  getMyInvitations,
  markInvitationsSeen,
} from '../api/profileApi';

// ── Freelancer Profile ─────────────────────────────────────────

export const useProfile = (filters?: {
  title?: string;
  skills?: string[];
  minRate?: number;
  maxRate?: number;
}) =>
  useQuery({
    queryKey: ['profile', filters],
    queryFn: () => getFreelancerProfile(filters),
  });

export const useProfileDetails = (userId: string) =>
  useQuery({
    queryKey: ['profile', userId],
    queryFn: () => getFreelancerProfileDetails(userId),
    enabled: !!userId,
  });

export const useUpdateProfile = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateFreelancerProfile,
    onSuccess: () => queryClient.invalidateQueries({queryKey: ['profile']}),
  });
};

export const useFreelancerCategories = () =>
  useQuery({
    queryKey: ['freelancer-categories'],
    queryFn: getAllFreelancerCategories,
  });

// ── Freelancer Membership ──────────────────────────────────────

export const useGetFreelancerMembershipPlan = () =>
  useQuery({
    queryKey: ['freelancer-membership-plan'],
    queryFn: getFreelancerMembershipPlan,
  });

export const useGetFreelancerMembershipStatus = () =>
  useQuery({
    queryKey: ['freelancer-membership-status'],
    queryFn: getFreelancerMembershipStatus,
  });

export const useGetFreelancerPlans = () =>
  useQuery({
    queryKey: ['freelancer-plans'],
    queryFn: getFreelancerPlans,
  });

// ── Freelancer Activity ────────────────────────────────────────

export const useGetFreelancerActivity = () =>
  useQuery({
    queryKey: ['freelancer-activity'],
    queryFn: getFreelancerActivity,
  });

// ── All Freelancer Profiles ────────────────────────────────────

export const useGetAllFreelancerProfiles = (
  params: {
    page?: number;
    limit?: number;
    search?: string;
    skills?: string[];
    minRate?: number;
    maxRate?: number;
    location?: string;
  } = {},
) =>
  useQuery({
    queryKey: ['all-freelancer-profiles', params],
    queryFn: () => getAllFreelancerProfiles(params),
    staleTime: 60_000,
  });

// ── Job Invites ────────────────────────────────────────────────

export const useSendInviteJobs = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: sendInviteJobs,
    onSuccess: () => queryClient.invalidateQueries({queryKey: ['job-invites']}),
  });
};

export const useGetJobInvites = (jobId: string) =>
  useQuery({
    queryKey: ['job-invites', jobId],
    queryFn: () => getJobInvites(jobId),
    enabled: !!jobId,
  });

// ── Client Jobs ────────────────────────────────────────────────

export const useCurrentJobsClients = (businessId?: string) =>
  useQuery({
    queryKey: ['current-jobs-clients', businessId],
    queryFn: () => getCurrentJobs(businessId),
  });

export const useGetClientDrafts = (businessId?: string) =>
  useQuery({
    queryKey: ['client-drafts', businessId],
    queryFn: () => getClientDrafts(businessId),
  });

export const useDeleteClientDraft = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draftId: string) => deleteClientDraft(draftId),
    onSuccess: () => queryClient.invalidateQueries({queryKey: ['client-drafts']}),
  });
};

export const usePublishClientDraft = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draftId: string) => publishClientDraft(draftId),
    onSuccess: () => queryClient.invalidateQueries({queryKey: ['client-drafts']}),
  });
};

export const useCompletedJobs = (page = 1, limit = 10, businessId?: string) =>
  useQuery({
    queryKey: ['completed-jobs', page, limit, businessId],
    queryFn: () => getClientCompletedJobs(page, limit, businessId),
  });

// ── Client Membership ──────────────────────────────────────────

export const useGetClientMembershipPlan = () =>
  useQuery({
    queryKey: ['client-membership-plan'],
    queryFn: getClientMembershipPlan,
  });

export const useGetClientMembershipStatus = () =>
  useQuery({
    queryKey: ['client-membership-status'],
    queryFn: getClientMembershipStatus,
  });

// ── Saved Jobs ─────────────────────────────────────────────────

export const useSaveJob = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveJob,
    onSuccess: () => queryClient.invalidateQueries({queryKey: ['saved-jobs']}),
  });
};

export const useUnsaveJob = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: unsaveJob,
    onSuccess: () => queryClient.invalidateQueries({queryKey: ['saved-jobs']}),
  });
};

export const useGetSavedJobs = () =>
  useQuery({
    queryKey: ['saved-jobs'],
    queryFn: getSavedJobs,
  });

// ── Proposals ─────────────────────────────────────────────────

export const useGetProposals = ({jobId, freelancerId}: {jobId?: string; freelancerId?: string}) =>
  useQuery({
    queryKey: ['proposals', jobId, freelancerId],
    queryFn: () => getProposals({jobId, freelancerId}),
    enabled: !!jobId || !!freelancerId,
  });

// ── Proposals (client view of applicants) ──────────────────────
export const useJobProposals = (jobId: string) =>
  useQuery({
    queryKey: ['job-proposals', jobId],
    queryFn: () => getProposals({jobId}),
    enabled: !!jobId,
  });

export const useSetProposalShortlist = (jobId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: setProposalShortlist,
    // Optimistic, like the website: flip status immediately, roll back on error.
    onMutate: async ({proposalId, action}) => {
      await queryClient.cancelQueries({queryKey: ['job-proposals', jobId]});
      const prev = queryClient.getQueryData<any>(['job-proposals', jobId]);
      queryClient.setQueryData<any>(['job-proposals', jobId], (old: any) => {
        if (!old?.proposals) return old;
        return {
          ...old,
          proposals: old.proposals.map((p: any) =>
            p._id === proposalId
              ? {...p, status: action === 'shortlist' ? 'shortlisted' : 'pending'}
              : p,
          ),
        };
      });
      return {prev};
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(['job-proposals', jobId], ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({queryKey: ['job-proposals', jobId]});
    },
  });
};

// ── Contacts ───────────────────────────────────────────────────

export const useGetContactsInfo = ({userId}: {userId: string}) =>
  useQuery({
    queryKey: ['contacts-info', userId],
    queryFn: () => getContactsInfo({userId}),
    enabled: !!userId,
  });

export const useContactsInfoEdit = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ContactsInfoEdit,
    onSuccess: (_, variables) =>
      queryClient.invalidateQueries({queryKey: ['contacts-info', variables.userId]}),
  });
};

// ── Client Send Message ────────────────────────────────────────

export const useClientSendMessage = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: clientSendMessage,
    onSuccess: () => queryClient.invalidateQueries({queryKey: ['client-messages']}),
  });
};

// ── Resume Videos ──────────────────────────────────────────────

export const useGetResumeVideos = () =>
  useQuery({
    queryKey: ['resume-videos'],
    queryFn: getResumeVideos,
    staleTime: 30_000,
  });

export const useGetResumeVideosByUserId = (userId: string) =>
  useQuery({
    queryKey: ['resume-videos', userId],
    queryFn: () => getResumeVideosByUserId(userId),
    enabled: !!userId,
    staleTime: 30_000,
  });

export const usePostResumeVideos = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({videos, append}: {videos: ResumeVideoItem[]; append?: boolean}) => postResumeVideos(videos, append),
    onSuccess: () => queryClient.invalidateQueries({queryKey: ['resume-videos']}),
  });
};

export const useDeleteResumeVideoById = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (videoId: string) => deleteResumeVideoById(videoId),
    onSuccess: () => queryClient.invalidateQueries({queryKey: ['resume-videos']}),
  });
};

export const useUpdateResumeVideoById = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({videoId, updatedData}: {videoId: string; updatedData: Partial<ResumeVideoItem>}) =>
      updateResumeVideoById(videoId, updatedData),
    onSuccess: () => queryClient.invalidateQueries({queryKey: ['resume-videos']}),
  });
};

export const useFreelancerCurrentJobs = (page = 1, limit = 10) =>
  useQuery({
    queryKey: ['freelancer-current-jobs', page, limit],
    queryFn: () => getFreelancerCurrentJobs(page, limit),
    // Keep the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
  });

export const useFreelancerCompletedJobs = (page = 1, limit = 10) =>
  useQuery({
    queryKey: ['freelancer-completed-jobs', page, limit],
    queryFn: () => getFreelancerCompletedJobs(page, limit),
    // Keep the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
  });

export const useBidInsights = (page = 1, limit = 10) =>
  useQuery({
    queryKey: ['bid-insights', page, limit],
    queryFn: () => getBidInsights(page, limit),
    // Keep the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
  });

// ── Client Saved Freelancers ────────────────────────────────────

export const useGetSavedFreelancers = () =>
  useQuery({
    queryKey: ['saved-freelancers'],
    queryFn: getSavedFreelancers,
    staleTime: 30_000,
  });

export const useSaveFreelancer = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveFreelancer,
    onSuccess: () => queryClient.invalidateQueries({queryKey: ['saved-freelancers']}),
  });
};

export const useUnsaveFreelancer = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: unsaveFreelancer,
    onSuccess: () => queryClient.invalidateQueries({queryKey: ['saved-freelancers']}),
  });
};

// ── Post Job Draft ──────────────────────────────────────────────

export const useCreateJobDraft = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createJobDraft,
    onSuccess: () => queryClient.invalidateQueries({queryKey: ['client-drafts']}),
  });
};

export const useUpdateJobDraft = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({draftId, data}: {draftId: string; data: any}) => updateJobDraft(draftId, data),
    onSuccess: () => queryClient.invalidateQueries({queryKey: ['client-drafts']}),
  });
};

// ── Open Client Jobs (for Hire for a Job modal) ─────────────────

export const useGetOpenClientJobs = () =>
  useQuery({
    queryKey: ['open-client-jobs'],
    queryFn: getOpenClientJobs,
    staleTime: 60_000,
  });

// ── Job Payment ─────────────────────────────────────────────────

export const useGetJobPaymentStatus = () =>
  useQuery({
    queryKey: ['job-payment-status'],
    queryFn: getJobPaymentStatus,
  });

export const useCreateJobPaymentOrder = () =>
  useMutation({mutationFn: createJobPaymentOrder});

export const useVerifyJobPayment = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: verifyJobPayment,
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: ['current-jobs-clients']});
      queryClient.invalidateQueries({queryKey: ['open-client-jobs']});
    },
  });
};

export const usePayJobFromWallet = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: payJobFromWallet,
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: ['current-jobs-clients']});
      queryClient.invalidateQueries({queryKey: ['open-client-jobs']});
      // The wallet balance/transactions queries (usePayment) read getWalletStatus.
      queryClient.invalidateQueries({queryKey: ['walletBalance']});
      queryClient.invalidateQueries({queryKey: ['walletTransactions']});
      queryClient.invalidateQueries({queryKey: ['walletStats']});
    },
  });
};


// ── Freelancer job invitations (website: GET /freelancer/invitations) ──
export const useMyInvitations = () =>
  useQuery({
    queryKey: ['my-invitations'],
    queryFn: getMyInvitations,
  });

export const useMarkInvitationsSeen = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markInvitationsSeen,
    onSuccess: () => queryClient.invalidateQueries({queryKey: ['my-invitations']}),
  });
};

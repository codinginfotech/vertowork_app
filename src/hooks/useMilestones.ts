import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getMilestones,
  proposeMilestones,
  approveMilestoneProposals,
  rejectMilestoneProposals,
  requestMilestoneRelease,
  approveMilestoneRelease,
  requestMilestoneRevision,
  respondExtraMilestone,
  type MilestoneAttachment,
} from '../api/milestoneApi';

export function useMilestones(jobId: string | null) {
  return useQuery({
    queryKey: ['milestones', jobId],
    queryFn: () => getMilestones(jobId!),
    enabled: !!jobId,
  });
}

export function useProposeMilestones() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: proposeMilestones,
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['milestones', variables.jobId] });
    },
  });
}

export function useApproveMilestones(jobId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: { milestoneId: string; chatId: string }) =>
      approveMilestoneProposals(params.milestoneId, params.chatId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['milestones', jobId] });
    },
  });
}

export function useRejectMilestones(jobId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: { milestoneId: string; reason: string; chatId: string }) =>
      rejectMilestoneProposals(params.milestoneId, params.reason, params.chatId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['milestones', jobId] });
    },
  });
}

export function useRequestMilestoneRelease(jobId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: { milestoneId: string; description: string; attachments: MilestoneAttachment[]; chatId: string }) =>
      requestMilestoneRelease(params.milestoneId, params.description, params.attachments, params.chatId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['milestones', jobId] });
    },
  });
}

export function useApproveMilestoneRelease(jobId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: { milestoneId: string; chatId: string }) =>
      approveMilestoneRelease(params.milestoneId, params.chatId),
    onSuccess: (_, variables) => {
      // A release moves money out of escrow, may complete the job and posts a
      // system message in the chat.
      queryClient.invalidateQueries({ queryKey: ['milestones', jobId] });
      queryClient.invalidateQueries({ queryKey: ['escrow-status', jobId] });
      queryClient.invalidateQueries({ queryKey: ['assigned-job', variables.chatId] });
      queryClient.invalidateQueries({ queryKey: ['chat-messages', variables.chatId] });
    },
  });
}

export function useRequestMilestoneRevision(jobId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: { milestoneId: string; reason: string; chatId: string }) =>
      requestMilestoneRevision(params.milestoneId, params.reason, params.chatId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['milestones', jobId] });
    },
  });
}

export function useRespondExtraMilestone(jobId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: { milestoneId: string; accept: boolean; chatId: string }) =>
      respondExtraMilestone(params.milestoneId, params.accept, params.chatId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['milestones', jobId] });
      queryClient.invalidateQueries({ queryKey: ['escrow-status', jobId] });
    },
  });
}

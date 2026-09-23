import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getMilestones,
  proposeMilestones,
  approveMilestoneProposals,
  rejectMilestoneProposals,
  requestMilestoneRelease,
  approveMilestoneRelease,
  requestMilestoneRevision,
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
    mutationFn: (params: { milestoneId: string; description: string; attachments: string[]; chatId: string }) =>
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['milestones', jobId] });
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

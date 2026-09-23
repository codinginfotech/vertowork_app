import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getSkillz,
  getSkillzById,
  getMySkillz,
  createSkillz,
  updateSkillz,
  deleteSkillz,
  ServiceFilters,
  ServiceInput,
  ServiceStatus,
} from '../api/skillzApi';

export const useSkillzList = (filters: ServiceFilters) =>
  useQuery({
    queryKey: ['skillz', filters],
    queryFn: () => getSkillz(filters),
    staleTime: 2 * 60 * 1000,
    placeholderData: prev => prev, // keep the current page visible while the next loads
  });

export const useSkillzDetail = (id: string, countView = true) =>
  useQuery({
    queryKey: ['skillz', 'detail', id],
    queryFn: () => getSkillzById(id, countView),
    enabled: !!id,
    staleTime: 60 * 1000,
  });

export const useMySkillz = (enabled = true) =>
  useQuery({
    queryKey: ['skillz', 'mine'],
    queryFn: getMySkillz,
    enabled,
    staleTime: 30 * 1000,
  });

export const useCreateSkillz = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ServiceInput) => createSkillz(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['skillz'] }),
  });
};

export const useUpdateSkillz = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<ServiceInput> & { status?: ServiceStatus } }) =>
      updateSkillz(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['skillz'] }),
  });
};

export const useDeleteSkillz = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteSkillz(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['skillz'] }),
  });
};

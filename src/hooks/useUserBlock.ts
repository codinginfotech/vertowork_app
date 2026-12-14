import { useCallback } from 'react';
import { Alert } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { blockUser, getBlockState, unblockUser } from '../api/safetyApi';
import { apiErrorMessage } from '../utils/errors';

/** Block state with one other user, and the actions on it. */
export function useUserBlock(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  const queryKey = ['user-block', userId];
  const { data } = useQuery({
    queryKey,
    queryFn: () => getBlockState(userId!),
    enabled: !!userId,
    staleTime: 60_000,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey });

  const block = useMutation({
    mutationFn: () => blockUser(userId!),
    onSuccess: refresh,
    onError: (err: any) => Alert.alert('Error', apiErrorMessage(err, "Couldn't block this user.")),
  });
  const unblock = useMutation({
    mutationFn: () => unblockUser(userId!),
    onSuccess: refresh,
    onError: (err: any) => Alert.alert('Error', apiErrorMessage(err, "Couldn't unblock this user.")),
  });
  const { mutate: runBlock } = block;

  const confirmBlock = useCallback(
    (userName?: string) => {
      Alert.alert(
        `Block ${userName || 'this user'}?`,
        "• They won't be able to message or call you.\n• Neither of you can start a new conversation.\n• They aren't told that you blocked them.\n• You can unblock them any time from this chat.",
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Block', style: 'destructive', onPress: () => runBlock() },
        ],
      );
    },
    [runBlock],
  );

  return {
    blockedByMe: !!data?.blockedByMe,
    blockedMe: !!data?.blockedMe,
    isBlocked: !!data?.blockedByMe || !!data?.blockedMe,
    unblock,
    confirmBlock,
    refresh,
  };
}

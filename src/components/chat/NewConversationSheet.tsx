/**
 * NewConversationSheet — ask to start a chat by email, and accept requests sent
 * to this user. Same flow as the website's NewConversationModal; the backend has
 * no decline route, so a request can only be accepted or left pending.
 */
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Icon from 'react-native-vector-icons/Feather';
import { Colors, Fonts, Spacing, Typography } from '../../theme';
import { acceptChatRequest, getChatRequests, sendChatRequest, type PendingRequest } from '../../api/chatApi';
import { useActingUserId } from '../../hooks/useAccount';
import { useAuthStore } from '../../store/authStore';
import { useChatStore } from '../../store/chatStore';
import { apiErrorMessage } from '../../utils/errors';
import { INVALID_EMAIL_MESSAGE, isValidEmail } from '../../utils/validation';

export function useChatRequests() {
  const me = useActingUserId();
  return useQuery({
    queryKey: ['chat-requests', me],
    queryFn: () => getChatRequests(me),
    enabled: !!me,
    staleTime: 30_000,
  });
}

interface Props {
  visible: boolean;
  onClose: () => void;
  /** A request was accepted: open its chat. */
  onConversationCreated: (chatId: string, request: PendingRequest, otherUserId?: string) => void;
}

export default function NewConversationSheet({ visible, onClose, onConversationCreated }: Props) {
  const me = useActingUserId();
  // The server sends the sender's email; client emails never reach the freelancer side.
  const showSenderEmail = useAuthStore(s => s.user?.role === 'client');
  const socket = useChatStore(s => s.socket);
  const queryClient = useQueryClient();
  const { data: requests = [], isLoading } = useChatRequests();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!visible) return;
    setEmail('');
    setError('');
    setSuccess('');
  }, [visible]);

  const send = useMutation({
    mutationFn: async () => {
      const to = email.trim();
      if (!to) throw new Error('Please enter an email address');
      if (!isValidEmail(to)) throw new Error(INVALID_EMAIL_MESSAGE);
      const data = await sendChatRequest(to);
      // 200 "Request already sent": a pending request exists. Not an error.
      if (!data.requestId) {
        if (/already sent/i.test(data.message || '')) return { alreadySent: true };
        throw new Error(data.message || 'Request already sent or failed');
      }
      socket?.emit('chat:request', { fromUserId: me, toUserId: to, requestId: data.requestId });
      return { alreadySent: false };
    },
    onSuccess: ({ alreadySent }) => {
      setError('');
      setEmail('');
      setSuccess(
        alreadySent
          ? 'You already sent a request to this person. They will see it when they open their messages.'
          : '✓ Request sent successfully',
      );
    },
    onError: (err: any) => {
      setSuccess('');
      setError(apiErrorMessage(err, 'Failed to send request. Please try again.'));
    },
  });

  const accept = useMutation({
    mutationFn: async (request: PendingRequest) => ({
      request,
      data: await acceptChatRequest(request._id),
    }),
    onSuccess: ({ request, data }) => {
      queryClient.invalidateQueries({ queryKey: ['chat-requests'] });
      queryClient.invalidateQueries({ queryKey: ['chat-list'] });
      if (data?.chatId) onConversationCreated(String(data.chatId), request, data.fromUserId);
    },
    onError: (err: any) => setError(apiErrorMessage(err, "Couldn't accept the request.")),
  });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>New Conversation</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Icon name="x" size={20} color={Colors.gray500} />
            </TouchableOpacity>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={styles.label}>Send a request</Text>
            <TextInput
              style={styles.input}
              placeholder="example@email.com"
              placeholderTextColor={Colors.textMuted}
              value={email}
              onChangeText={t => {
                setEmail(t);
                setError('');
                setSuccess('');
              }}
              autoCapitalize="none"
              keyboardType="email-address"
            />
            {!!error && <Text style={styles.error}>{error}</Text>}
            {!!success && <Text style={styles.success}>{success}</Text>}
            <TouchableOpacity style={styles.sendBtn} onPress={() => send.mutate()} disabled={send.isPending}>
              <Text style={styles.sendText}>{send.isPending ? 'Sending…' : 'Send Request'}</Text>
            </TouchableOpacity>

            <Text style={styles.label}>Pending requests ({requests.length})</Text>
            {isLoading ? (
              <ActivityIndicator color={Colors.accentNavy} />
            ) : requests.length === 0 ? (
              <Text style={styles.muted}>No pending requests.</Text>
            ) : (
              requests.map(request => (
                <View key={request._id} style={styles.requestRow}>
                  <Text style={styles.requestFrom} numberOfLines={1}>
                    {showSenderEmail
                      ? request.fromUserId
                      : `Chat request · ${new Date(request.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}
                  </Text>
                  <TouchableOpacity
                    style={styles.acceptBtn}
                    onPress={() => accept.mutate(request)}
                    disabled={accept.isPending}
                  >
                    <Text style={styles.acceptText}>Accept</Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.white,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: Spacing.base,
    paddingBottom: 28,
    maxHeight: '85%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 12,
    marginBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  title: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  closeBtn: {
    marginLeft: 'auto',
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },
  label: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.textSecondary,
    marginTop: 14,
    marginBottom: 6,
  },
  input: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    height: 46,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.gray200,
    backgroundColor: Colors.inputBg,
  },
  error: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.error,
    marginTop: 6,
  },
  success: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.accentNavy,
    marginTop: 6,
  },
  sendBtn: {
    alignItems: 'center',
    marginTop: 10,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: Colors.accentNavy,
  },
  sendText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.white,
  },
  muted: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textMuted,
  },
  requestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  requestFrom: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
  },
  acceptBtn: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: Colors.accent,
  },
  acceptText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.white,
  },
});

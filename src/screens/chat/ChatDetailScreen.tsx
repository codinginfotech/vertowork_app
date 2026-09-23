/**
 * ChatDetailScreen — the full chat interface
 * Header + pinned job + messages + milestones + review section
 */
import React, {
  useState,
  useRef,
  useCallback,
  useEffect,
  useMemo,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRoute, useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { useAuthStore } from '../../store/authStore';
import { useChatStore } from '../../store/chatStore';
import { useCallStore } from '../../store/callStore';
import { useSocket } from '../../hooks/useSocket';
import {
  useChatMessages,
  useAssignedJob,
  useAssignJob,
  useMilestones,
  useSendMessage,
  useMarkRead,
  useUploadChatFile,
} from '../../hooks/useChat';
import MessageBubble from '../../components/chat/MessageBubble';
import TypingIndicator from '../../components/chat/TypingIndicator';
import PinnedJobBar from '../../components/chat/PinnedJobBar';
import MilestoneSheet from '../../components/chat/MilestoneSheet';
import ReviewForm from '../../components/chat/ReviewForm';
import ChatParticipantSheet from './ChatParticipantSheet';
import AttachmentPicker from '../../components/chat/AttachmentPicker';
import { getPrivacyAwareName, getInitials } from '../../utils/chatUtils';

const TYPING_TIMEOUT = 1500;

export default function ChatDetailScreen() {
  const route = useRoute<any>();
  const navigation = useNavigation<any>();
  const { user } = useAuthStore();
  const { typingUsers, setActiveChatId, onlineUsers } = useChatStore();
  const socket = useSocket();

  const { chatId, otherUserId, otherUserName, jobId, conversation } = route.params || {};

  const [inputText, setInputText] = useState('');
  const [participantSheetVisible, setParticipantSheetVisible] = useState(false);
  const [milestoneSheetVisible, setMilestoneSheetVisible] = useState(false);
  const [attachmentPickerVisible, setAttachmentPickerVisible] = useState(false);
  const [emojiPickerVisible, setEmojiPickerVisible] = useState(false);
  const [assignLoading, setAssignLoading] = useState(false);
  const insets = useSafeAreaInsets();
  const flatListRef = useRef<FlatList>(null);
  const inputRef = useRef<TextInput>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Data hooks ──────────────────────────────────────────────────────────────
  const { data: messagesData, isLoading: messagesLoading, refetch: refetchMessages } = useChatMessages(chatId);
  const { data: assignedJobData, refetch: refetchJob } = useAssignedJob(chatId);
  const sendMessage = useSendMessage();
  const markRead = useMarkRead();
  const uploadChatFileMutation = useUploadChatFile();
  const assignJobMutation = useAssignJob();

  const messages = messagesData?.messages || [];
  const isFrozen = messagesData?.isFrozen || false;
  const pinnedJob = assignedJobData?.pinnedJob || null;
  const isAssigned = assignedJobData?.assigned || false;

  // ── Milestones ──────────────────────────────────────────────────────────────
  const jobIdForMilestones = pinnedJob?.jobId || jobId;
  const { data: milestones = [], refetch: refetchMilestones } = useMilestones(jobIdForMilestones);

  // ── Payment status ────────────────────────────────────────────────────────
  // GET /api/chat/assign-job already returns pinnedJob.paymentStatus, so there
  // is no separate call to make. The website treats "paid", "deposit" and
  // "escrow_funded" as funded — escrow_funded is the normal path, and checking
  // only for "paid" blocked assignment on properly funded jobs.
  const FUNDED_STATUSES = ['paid', 'deposit', 'escrow_funded'];
  const isJobFunded = (status?: string) => !!status && FUNDED_STATUSES.includes(status);

  // ── Participant details ──────────────────────────────────────────────────────
  const participant = conversation?.participantDetails?.[0] || {
    _id: otherUserId,
    name: otherUserName,
    role: user?.role === 'client' ? 'freelancer' : 'client',
  };

  const displayName = getPrivacyAwareName(
    { name: participant.name, role: participant.role },
    user?.role as any,
  );
  const isOtherOnline = !!onlineUsers[participant._id ?? ''];
  const isTyping = (typingUsers[chatId] || []).length > 0;

  // ── Socket setup ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (chatId) {
      setActiveChatId(chatId);
      socket.joinChat(chatId);
      socket.checkOnline(participant._id);
      markRead.mutate(chatId);
    }
    return () => {
      setActiveChatId(null);
    };
  }, [chatId]);

  // WhatsApp behaviour: a message that lands while you are already looking at
  // the chat counts as seen immediately — re-mark read whenever the newest
  // message is from the other person. Guarded on the message id so this fires
  // once per incoming message, not on every render.
  const lastMarkedIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!chatId || messages.length === 0) return;
    const last = messages[messages.length - 1];
    if (!last?._id) return;
    const fromOther = last.senderId && last.senderId !== user?.id;
    if (fromOther && lastMarkedIdRef.current !== last._id) {
      lastMarkedIdRef.current = last._id;
      markRead.mutate(chatId);
    }
  }, [messages, chatId, user?.id]);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages.length]);

  // ── Input & Typing ──────────────────────────────────────────────────────────
  const handleInputChange = useCallback((text: string) => {
    setInputText(text);
    socket.startTyping(chatId);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      socket.stopTyping(chatId);
    }, TYPING_TIMEOUT);
  }, [chatId, socket]);

  const handleSend = useCallback(() => {
    const text = inputText.trim();
    if (!text || isFrozen || sendMessage.isPending) return;

    const message = {
      senderId: user!.id,
      receiverId: participant._id,
      content: text,
      messageType: 'text' as const,
      readBy: [user!.id],
    };

    // Clear input immediately for UX
    setInputText('');
    socket.stopTyping(chatId);

    sendMessage.mutate(
      { chatId, message },
      {
        onSuccess: () => {
          // Broadcast to other user via socket
          socket.sendSocketMessage(chatId, { ...message, timestamp: new Date().toISOString() });
        },
        onError: (e: any) => {
          if (e?.data?.restricted) {
            Alert.alert('Message Blocked', e.message);
          } else if (e?.data?.frozen) {
            Alert.alert('Chat Frozen', 'This conversation is frozen due to an active dispute.');
          } else {
            Alert.alert('Error', e.message || 'Failed to send message');
          }
        },
      },
    );
  }, [inputText, isFrozen, chatId, user, participant, sendMessage, socket]);

  // ── Assign Job with payment gate ─────────────────────────────────────────────
  const handleAssignPress = useCallback(async () => {
    if (!pinnedJob || isAssigned) return;
    const jobIdToCheck = pinnedJob.jobId;
    if (!jobIdToCheck) return;

    setAssignLoading(true);
    try {
      // Re-fetch the pinned job so the payment status is current.
      const result = await refetchJob();
      const status =
        result?.data?.pinnedJob?.paymentStatus ?? pinnedJob?.paymentStatus;

      if (isJobFunded(status)) {
        // Payment confirmed — assign the job directly
        assignJobMutation.mutate(
          { chatId, jobId: jobIdToCheck, freelancerId: participant._id },
          {
            onSuccess: () => {
              Alert.alert('🎉 Job Assigned!', `You've successfully assigned "${pinnedJob.jobTitle}" to ${displayName}.`);
              refetchJob();
            },
            onError: (err: any) => {
              Alert.alert('Assignment Failed', err?.message || 'Could not assign job. Please try again.');
            },
          },
        );
      } else {
        // Payment pending — redirect to payment screen
        Alert.alert(
          'Payment Required',
          'You need to complete the payment before assigning this job to a freelancer.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Pay Now',
              onPress: () =>
                navigation.navigate('ClientPayment', {
                  jobId: jobIdToCheck,
                  jobTitle: pinnedJob.jobTitle,
                  jobBudget: pinnedJob.jobBudget,
                  jobCurrency: pinnedJob.jobCurrency || 'INR',
                  paymentOption: pinnedJob.paymentOption || 'pay_now',
                  fromChat: true,
                  chatId,
                }),
            },
          ],
        );
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to check payment status. Please try again.');
    } finally {
      setAssignLoading(false);
    }
  }, [pinnedJob, isAssigned, chatId, participant._id, displayName, assignJobMutation, navigation, refetchJob]);

  // ── Refresh all data ─────────────────────────────────────────────────────────
  const handleRefreshAll = useCallback(() => {
    refetchMessages();
    refetchJob();
    refetchMilestones();
  }, [refetchMessages, refetchJob, refetchMilestones]);

  // ── Render message ───────────────────────────────────────────────────────────
  const renderMessage = useCallback(({ item }: { item: any }) => {
    const isOwn = item.senderId === user?.id;
    return <MessageBubble message={item} isOwn={isOwn} />;
  }, [user?.id]);

  // ── Footer: milestones + review ──────────────────────────────────────────────
  const ListFooter = useMemo(() => (
    <View>
      {/* Review after completion */}
      {pinnedJob?.jobStatus === 'completed' && (
        <ReviewForm
          jobId={pinnedJob.jobId}
          reviewedUserId={participant._id}
          reviewedUserName={displayName}
          pinnedJob={pinnedJob}
        />
      )}

      <View style={{ height: 12 }} />
    </View>
  ), [milestones, jobIdForMilestones, chatId, pinnedJob, participant._id, displayName, handleRefreshAll]);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Icon name="arrow-left" size={20} color={Colors.text} />
        </TouchableOpacity>

        {/* Avatar + name — non-tappable, just display */}
        <View style={styles.headerCenter}>
          <View style={[styles.headerAvatar, { backgroundColor: Colors.accentNavy }]}>
            <Text style={styles.headerAvatarText}>{getInitials(displayName)}</Text>
          </View>
          <View>
            <Text style={styles.headerName}>{displayName}</Text>
            <View style={styles.headerOnlineRow}>
              <View style={[styles.headerOnlineDot, { backgroundColor: isOtherOnline ? Colors.success : Colors.gray300 }]} />
              <Text style={styles.headerOnlineLabel}>{isOtherOnline ? 'Online' : 'Offline'}</Text>
            </View>
          </View>
        </View>

        {/* Action buttons: Video call + Milestones + Three-dot */}
        <View style={styles.headerActions}>
          {jobIdForMilestones && (
            <TouchableOpacity
              style={styles.milestonesBtn}
              onPress={() => setMilestoneSheetVisible(true)}
            >
              <Icon name="layers" size={14} color={Colors.accentNavy} />
              <Text style={styles.milestonesBtnText}>Milestones</Text>
            </TouchableOpacity>
          )}

          {/* Audio call button — camera can be turned on mid-call */}
          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={() => useCallStore.getState().startCall({
              chatId,
              otherUserId: participant._id,
              otherUserName: displayName,
              isOutgoing: true,
            })}
          >
            <Icon name="phone" size={20} color={Colors.accentNavy} />
          </TouchableOpacity>

          {/* Three-dot → opens Chat Info bottom sheet */}
          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={() => setParticipantSheetVisible(true)}
          >
            <Icon name="more-vertical" size={20} color={Colors.accentNavy} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Pinned Job Bar */}
      <PinnedJobBar
        pinnedJob={pinnedJob}
        assigned={isAssigned}
        onAssignPress={handleAssignPress}
      />

      {/* Assign loading overlay */}
      {assignLoading && (
        <View style={styles.assignOverlay}>
          <ActivityIndicator size="small" color={Colors.accent} />
          <Text style={styles.assignOverlayText}>Checking payment status…</Text>
        </View>
      )}

      {/* Frozen banner */}
      {isFrozen && (
        <View style={styles.frozenBanner}>
          <Icon name="lock" size={14} color='#92400E' />
          <Text style={styles.frozenText}>
            This conversation is frozen due to an active dispute.
          </Text>
        </View>
      )}

      {/* Messages */}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        {messagesLoading ? (
          <View style={styles.loadingCenter}>
            <ActivityIndicator size="large" color={Colors.accentNavy} />
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => item._id?.toString()}
            renderItem={renderMessage}
            ListFooterComponent={ListFooter}
            ListEmptyComponent={
              <View style={styles.emptyMessages}>
                <Icon name="message-circle" size={40} color={Colors.gray300} />
                <Text style={styles.emptyText}>No messages yet. Say hello! 👋</Text>
              </View>
            }
            contentContainerStyle={styles.messagesList}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: false })}
          />
        )}

        {/* Typing indicator */}
        <TypingIndicator visible={isTyping} />

        {/* Input Bar */}
        <View style={styles.inputBar}>
          <TouchableOpacity style={styles.attachBtn} onPress={() => setAttachmentPickerVisible(true)}>
            <Icon name="paperclip" size={20} color={Colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.emojiBtn}
            onPress={() => {
              if (emojiPickerVisible) {
                inputRef.current?.focus();
              } else {
                Keyboard.dismiss();
                setEmojiPickerVisible(true);
              }
            }}
          >
            <Icon name="smile" size={20} color={emojiPickerVisible ? Colors.accent : Colors.textMuted} />
          </TouchableOpacity>
          <TextInput
            ref={inputRef}
            style={styles.input}
            placeholder={isFrozen ? 'Chat is frozen due to dispute...' : 'Type your message...'}
            placeholderTextColor={Colors.textMuted}
            value={inputText}
            onChangeText={handleInputChange}
            onFocus={() => setEmojiPickerVisible(false)}
            multiline
            maxLength={2000}
            editable={!isFrozen}
          />
          <TouchableOpacity
            style={[
              styles.sendBtn,
              (!inputText.trim() || isFrozen) && styles.sendBtnDisabled,
            ]}
            onPress={handleSend}
            disabled={!inputText.trim() || isFrozen || sendMessage.isPending}
          >
            {sendMessage.isPending ? (
              <ActivityIndicator size="small" color={Colors.white} />
            ) : (
              <Icon name="send" size={16} color={Colors.white} />
            )}
          </TouchableOpacity>
        </View>

        {/* Emoji picker bottom tray */}
        {emojiPickerVisible && (
          <View style={styles.emojiPickerContainer}>
            <FlatList
              data={[
                '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😙', '😚',
                '😋', '😛', '😝', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🤩', '🥳', '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '☹️', '😣',
                '😖', '😫', '😩', '🥺', '😢', '😭', '😤', '😠', '😡', '🤬', '🤯', '😳', '🥵', '🥶', '😱', '😨', '😰', '😥', '😓', '🤗',
                '🤔', '🤭', '🤫', '🤥', '😶', '😐', '😑', '😬', '🙄', '😯', '😦', '😧', '😮', '😲', '🥱', '😴', '🤤', '😪', '😵', '🤐',
                '🥴', '🤢', '🤮', '🤧', '😷', '🤒', '🤕', '🤑', '🤠', '😈', '👿', '👹', '👺', '🤡', '💩', '👻', '💀', '☠️', '👽', '👾',
                '🤖', '🎃', '👋', '🤚', '🖐️', '✋', '🖖', '👌', '🤏', '✌️', '🤞', '🤟', '🤘', '🤙', '👈', '👉', '👆', '🖕', '👇', '☝️',
                '👍', '👎', '✊', '👊', '🤛', '🤜', '👏', '🙌', '👐', '🤲', '🤝', '🙏', '✍️', '💅', '🤳', '💪', '🧠', '🦷', '👀', '❤️',
                '💖', '🔥', '✨', '🎉', '🌟', '💯', '👍', '🙏', '👏', '🙌', '🎈', '🎁', '🎂', '☕', '🍕', '🍔', '🍺', '🍷', '✈️', '🚗'
              ]}
              numColumns={8}
              keyExtractor={(item, index) => index.toString()}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.emojiItem}
                  onPress={() => setInputText(prev => prev + item)}
                >
                  <Text style={styles.emojiText}>{item}</Text>
                </TouchableOpacity>
              )}
              contentContainerStyle={styles.emojiListContent}
              keyboardShouldPersistTaps="handled"
            />
          </View>
        )}
      </KeyboardAvoidingView>

      {/* Participant Sheet */}
      <ChatParticipantSheet
        visible={participantSheetVisible}
        onClose={() => setParticipantSheetVisible(false)}
        participant={participant}
        displayName={displayName}
        chatId={chatId}
        pinnedJob={pinnedJob}
        myRole={user?.role || 'freelancer'}
      />

      {/* Attachment Picker */}
      <AttachmentPicker
        visible={attachmentPickerVisible}
        onClose={() => setAttachmentPickerVisible(false)}
        onPick={async (file) => {
          setAttachmentPickerVisible(false);
          try {
            const formData = new FormData();
            formData.append('file', {
              uri: file.uri,
              name: file.name,
              type: file.type || 'application/octet-stream',
            } as any);
            formData.append('chatId', chatId);

            // Trigger upload to web server
            const uploadRes = await uploadChatFileMutation.mutateAsync(formData);
            const serverFileUrl = uploadRes.url || (uploadRes as any).fileUrl;

            if (!serverFileUrl) {
              Alert.alert('Upload Failed', 'Failed to retrieve uploaded file path.');
              return;
            }

            // Send message with remote server path
            const message = {
              senderId: user!.id,
              receiverId: participant._id,
              content: '',
              fileUrl: serverFileUrl,
              fileName: file.name,
              fileType: file.type,
              messageType: file.type?.startsWith('image') ? 'image' as const : 'file' as const,
              readBy: [user!.id],
            };
            sendMessage.mutate({ chatId, message });
          } catch (err: any) {
            console.error('File upload error:', err);
            Alert.alert('Error', err?.response?.data?.error || 'Failed to upload attachment.');
          }
        }}
      />

      {jobIdForMilestones && (
        <MilestoneSheet
          visible={milestoneSheetVisible}
          onClose={() => setMilestoneSheetVisible(false)}
          jobId={jobIdForMilestones}
          chatId={chatId}
          myRole={user?.role as 'client' | 'freelancer'}
          jobBudget={pinnedJob?.jobBudget ?? null}
          jobCurrency={pinnedJob?.jobCurrency || 'INR'}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.primaryLight,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
    ...Shadows.sm,
  },
  backBtn: {
    padding: 6,
    marginRight: 4,
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerAvatarText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
  },
  headerName: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  headerOnlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  headerOnlineDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  headerOnlineLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textMuted,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerIconBtn: {
    padding: 8,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.gray100,
  },
  milestonesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: Colors.gray100,
    borderWidth: 1,
    borderColor: Colors.gray200,
  },
  milestonesBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
  },
  frozenBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: Spacing.base,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
  },
  frozenText: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: '#92400E',
  },
  messagesList: {
    paddingTop: 8,
    paddingBottom: 4,
  },
  loadingCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyMessages: {
    alignItems: 'center',
    paddingVertical: 48,
    gap: 12,
  },
  emptyText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textMuted,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 8,
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.gray200,
    gap: 6,
  },
  attachBtn: {
    padding: 8,
    marginBottom: 2,
  },
  emojiBtn: {
    padding: 8,
    marginBottom: 2,
  },
  input: {
    flex: 1,
    backgroundColor: Colors.inputBg,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.xl,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    maxHeight: 100,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.accentNavy,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2,
  },
  sendBtnDisabled: {
    backgroundColor: Colors.gray300,
  },
  emojiPickerContainer: {
    height: 250,
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.gray200,
  },
  emojiListContent: {
    paddingHorizontal: 8,
    paddingVertical: 12,
  },
  emojiItem: {
    flex: 1,
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emojiText: {
    fontFamily: Fonts.family,
    fontSize: 24,
  },
  assignOverlay: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.95)',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
  },
  assignOverlayText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textMuted,
  },
});

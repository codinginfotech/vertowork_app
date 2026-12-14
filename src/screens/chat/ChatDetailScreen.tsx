/**
 * ChatDetailScreen — the full chat interface
 * Header + pinned job + pinned messages + messages + composer.
 * Behaviour mirrors the website's ChatWindow; long press replaces its hover buttons.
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
  ScrollView,
  Image,
  useWindowDimensions,
} from 'react-native';
import { useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing, BorderRadius } from '../../theme';
import ScreenHeader, { HeaderIconButton } from '../../components/common/ScreenHeader';
import { useAuthStore } from '../../store/authStore';
import { useActingUserId } from '../../hooks/useAccount';
import { useChatStore } from '../../store/chatStore';
import { useCallStore } from '../../store/callStore';
import { useSocket } from '../../hooks/useSocket';
import {
  useChatList,
  useChatMessages,
  useAssignedJob,
  useAssignJob,
  useAutoIntroMessage,
  useMessageActions,
  useSendMessage,
  useMarkRead,
  useUploadChatFile,
} from '../../hooks/useChat';
import MessageBubble from '../../components/chat/MessageBubble';
import MessageActionSheet, { type MessageAction } from '../../components/chat/MessageActionSheet';
import TypingIndicator from '../../components/chat/TypingIndicator';
import PinnedJobBar from '../../components/chat/PinnedJobBar';
import EscrowBalanceBar from '../../components/chat/EscrowBalanceBar';
import MilestoneSheet from '../../components/chat/MilestoneSheet';
import ReviewForm from '../../components/chat/ReviewForm';
import ChatParticipantSheet from './ChatParticipantSheet';
import AttachmentPicker from '../../components/chat/AttachmentPicker';
import ReportDialog from '../../components/chat/ReportDialog';
import {
  MeetingRecapsSheet,
  ScheduleCallDialog,
  ScheduledCallCard,
} from '../../components/chat/ScheduledCalls';
import { useUserBlock } from '../../hooks/useUserBlock';
import type { ReportTarget } from '../../api/safetyApi';
import { getPrivacyAwareName } from '../../utils/chatUtils';
import { filterMessage } from '../../utils/messageFilter';
import { fundJobEscrow } from '../../utils/escrowPayment';
import {
  canChangeMessage,
  DELETED_MESSAGE_TEXT,
  getMessageText,
  resolveFileUrl,
} from '../../utils/chatMessages';
import { apiErrorMessage } from '../../utils/errors';
import { getCurrencySymbol } from '../../utils/currency';

const TYPING_TIMEOUT = 2000;
// Re-sent while typing, so the peer's "typing..." (which expires on its own) stays up.
const TYPING_REFRESH_MS = 3000;
const BANNER_MS = 5000;
// Banner titles: a refused message vs. an edit / delete / pin / upload that failed.
const BLOCKED_TITLE = 'Message Blocked';
const ACTION_FAILED_TITLE = "Couldn't complete that";

const EMOJIS = [
  '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😙', '😚',
  '😋', '😛', '😝', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🤩', '🥳', '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '☹️', '😣',
  '😖', '😫', '😩', '🥺', '😢', '😭', '😤', '😠', '😡', '🤬', '🤯', '😳', '🥵', '🥶', '😱', '😨', '😰', '😥', '😓', '🤗',
  '🤔', '🤭', '🤫', '🤥', '😶', '😐', '😑', '😬', '🙄', '😯', '😦', '😧', '😮', '😲', '🥱', '😴', '🤤', '😪', '😵', '🤐',
  '🥴', '🤢', '🤮', '🤧', '😷', '🤒', '🤕', '🤑', '🤠', '😈', '👿', '👹', '👺', '🤡', '💩', '👻', '💀', '☠️', '👽', '👾',
  '🤖', '🎃', '👋', '🤚', '🖐️', '✋', '🖖', '👌', '🤏', '✌️', '🤞', '🤟', '🤘', '🤙', '👈', '👉', '👆', '🖕', '👇', '☝️',
  '👍', '👎', '✊', '👊', '🤛', '🤜', '👏', '🙌', '👐', '🤲', '🤝', '🙏', '✍️', '💅', '🤳', '💪', '🧠', '🦷', '👀', '❤️',
  '💖', '🔥', '✨', '🎉', '🌟', '💯', '👍', '🙏', '👏', '🙌', '🎈', '🎁', '🎂', '☕', '🍕', '🍔', '🍺', '🍷', '✈️', '🚗',
];

const dayLabel = (d: Date) =>
  d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

export default function ChatDetailScreen() {
  const route = useRoute<any>();
  const { user } = useAuthStore();
  // Agency mode: the agency is "me" here; user.id is the team member.
  const me = useActingUserId();
  const { typingUsers, setActiveChatId, onlineUsers, appActive } = useChatStore();
  const socket = useSocket();

  const { chatId, otherUserId, otherUserName, jobId, conversation } = route.params || {};

  const [inputText, setInputText] = useState('');
  const [participantSheetVisible, setParticipantSheetVisible] = useState(false);
  const [milestoneSheetVisible, setMilestoneSheetVisible] = useState(false);
  const [attachmentPickerVisible, setAttachmentPickerVisible] = useState(false);
  const [emojiPickerVisible, setEmojiPickerVisible] = useState(false);
  const [assignLoading, setAssignLoading] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [restrictionError, setRestrictionError] = useState<string | null>(null);
  const [bannerTitle, setBannerTitle] = useState(BLOCKED_TITLE);
  // Editing one of my messages in the composer, and the message whose actions are open.
  const [editingMessage, setEditingMessage] = useState<any | null>(null);
  const [actionMessage, setActionMessage] = useState<any | null>(null);
  // Phone button menu (call now / schedule), the schedule form and the recaps list.
  const [callMenuOpen, setCallMenuOpen] = useState(false);
  const [schedulingCall, setSchedulingCall] = useState(false);
  const [recapsOpen, setRecapsOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  // Search inside this chat.
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentMatch, setCurrentMatch] = useState(-1);
  // What the server last said about the job's payment, so the button matches
  // the job's real state without reloading the chat.
  const [paymentOverride, setPaymentOverride] = useState<string | null>(null);

  // Phones narrower than this get an icon-only Milestones button so the name keeps room.
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const compactHeader = windowWidth < 400;
  const flatListRef = useRef<FlatList>(null);
  const inputRef = useRef<TextInput>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);
  const lastTypingSentRef = useRef(0);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const didInitialScrollRef = useRef(false);
  const assigningRef = useRef(false);
  // The composer's text as of the last keystroke. Read and cleared synchronously
  // on send, so a fast double tap can't send the same text twice.
  const draftRef = useRef('');
  const setDraft = useCallback((value: string) => {
    draftRef.current = value;
    setInputText(value);
  }, []);

  // ── Data hooks ──────────────────────────────────────────────────────────────
  const { data: chatList } = useChatList();
  const { data: messagesData, isLoading: messagesLoading } = useChatMessages(chatId);
  const { data: assignedJobData, refetch: refetchJob } = useAssignedJob(chatId);
  const sendMessage = useSendMessage();
  const { edit: editMessage, remove: deleteMessage, togglePin, discard: discardMessage } = useMessageActions(chatId);
  const uploadChatFileMutation = useUploadChatFile();
  const assignJobMutation = useAssignJob();

  const messages: any[] = useMemo(() => messagesData?.messages || [], [messagesData?.messages]);
  const isFrozen = messagesData?.isFrozen || false;
  const pinnedJob = assignedJobData?.pinnedJob || null;
  const isAssigned = assignedJobData?.assigned || false;
  const pinnedMessages = useMemo(() => messages.filter(m => m.pinned && !m.deletedAt), [messages]);

  // Opened from a notification: the chat's details come from the list.
  const chat = conversation || chatList?.find((c: any) => c._id === chatId);
  const chatLocked = isFrozen || chat?.status === 'disputed';

  const jobIdForMilestones = pinnedJob?.jobId || jobId;
  useAutoIntroMessage(chatId, pinnedJob?.jobId);

  // ── Participant details ──────────────────────────────────────────────────────
  const participant = chat?.participantDetails?.[0] || {
    _id:
      otherUserId ||
      chat?.participants?.find((p: any) => String(p) !== String(me)),
    name: otherUserName,
    role: user?.role === 'client' ? 'freelancer' : 'client',
  };

  const displayName = getPrivacyAwareName(
    { name: participant.name, role: participant.role },
    user?.role as any,
  );
  // Header photo: freelancers see a client's initials only (client privacy rule).
  const hidePhoto = user?.role === 'freelancer' && participant?.role === 'client';
  const headerImage = !hidePhoto && participant?.profileImage ? resolveFileUrl(participant.profileImage) : '';
  const isOtherOnline = !!onlineUsers[participant._id ?? ''];
  const isTyping = (typingUsers[chatId] || []).length > 0;
  const markRead = useMarkRead(participant._id);

  // A block in either direction replaces the composer; the server refuses the message anyway.
  const blockState = useUserBlock(participant._id);
  const { refresh: refreshBlock } = blockState;
  const inCall = useCallStore(s => !!s.activeCall);

  // Starts an audio call with this chat's other participant (phone menu, scheduled-call Join).
  const startCall = useCallback(() => {
    useCallStore.getState().startCall({
      chatId,
      otherUserId: participant._id,
      otherUserName: displayName,
      isOutgoing: true,
    });
  }, [chatId, participant._id, displayName]);

  // Only the client may pin; the job's own client when a job is linked.
  const isClient = pinnedJob?.clientId
    ? String(me) === String(pinnedJob.clientId)
    : user?.role === 'client';

  const showBanner = useCallback((text: string, title: string = BLOCKED_TITLE) => {
    setBannerTitle(title);
    setRestrictionError(text);
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = setTimeout(() => setRestrictionError(null), BANNER_MS);
  }, []);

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
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId]);

  useEffect(() => () => {
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
  }, []);

  // WhatsApp behaviour: a message that lands while you are already looking at
  // the chat counts as seen immediately — re-mark read whenever the newest
  // message is from the other person. Guarded on the message id so this fires
  // once per incoming message, not on every render.
  // Not while the app is in the background: that would show the sender ✓✓
  // for a message nobody has seen. It runs again when the app comes back.
  const lastMarkedIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!chatId || messages.length === 0 || !appActive) return;
    const last = messages[messages.length - 1];
    if (!last?._id) return;
    const fromOther = last.senderId && String(last.senderId) !== String(me);
    if (fromOther && lastMarkedIdRef.current !== last._id) {
      lastMarkedIdRef.current = last._id;
      markRead.mutate(chatId);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, chatId, me, appActive]);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (messages.length > 0 && !searchOpen) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length]);

  // The payment state from the server wins, except a funded escrow, which a
  // reload read before the payment landed must not undo.
  useEffect(() => {
    setPaymentOverride(o =>
      o === 'escrow_funded' && pinnedJob?.paymentStatus === 'pending_assignment' ? o : null,
    );
  }, [pinnedJob?.paymentStatus]);
  const paymentStatus = paymentOverride ?? pinnedJob?.paymentStatus;
  const depositRequired = paymentStatus === 'pending_assignment';

  // ── Scrolling to a message (pinned bar, search) ──────────────────────────────
  const scrollToIndex = useCallback((index: number) => {
    if (index < 0) return;
    flatListRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
  }, []);

  const scrollToMessage = useCallback(
    (target: any) => {
      scrollToIndex(messages.findIndex(m => String(m._id) === String(target._id)));
    },
    [messages, scrollToIndex],
  );

  // ── Search inside the chat ───────────────────────────────────────────────────
  const term = searchOpen ? searchTerm.trim() : '';
  const matchingIndices = useMemo(() => {
    if (!term) return [] as number[];
    const lower = term.toLowerCase();
    return messages.reduce<number[]>((acc, m, i) => {
      if (!m.deletedAt && getMessageText(m).toLowerCase().includes(lower)) acc.push(i);
      return acc;
    }, []);
  }, [messages, term]);

  useEffect(() => {
    if (!term || matchingIndices.length === 0) {
      setCurrentMatch(-1);
      return;
    }
    setCurrentMatch(0);
    scrollToIndex(matchingIndices[0]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, matchingIndices.length]);

  const stepMatch = (delta: number) => {
    if (!matchingIndices.length) return;
    const next = (currentMatch + delta + matchingIndices.length) % matchingIndices.length;
    setCurrentMatch(next);
    scrollToIndex(matchingIndices[next]);
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setSearchTerm('');
  };

  // ── Input & Typing ──────────────────────────────────────────────────────────
  const stopTyping = useCallback(() => {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (isTypingRef.current) {
      isTypingRef.current = false;
      socket.stopTyping(chatId);
    }
  }, [chatId, socket]);

  const handleInputChange = useCallback((text: string) => {
    setDraft(text);
    if (editingMessage) return;
    if (!isTypingRef.current || Date.now() - lastTypingSentRef.current > TYPING_REFRESH_MS) {
      isTypingRef.current = true;
      lastTypingSentRef.current = Date.now();
      socket.startTyping(chatId);
    }
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(stopTyping, TYPING_TIMEOUT);
  }, [chatId, socket, editingMessage, setDraft, stopTyping]);

  const handleSend = useCallback(() => {
    const text = draftRef.current.trim();
    if (!text || chatLocked) return;

    const filterResult = filterMessage(text);
    if (filterResult.blocked) {
      showBanner(filterResult.reason);
      return;
    }

    // Clear straight away: the next message can be typed at once.
    setDraft('');
    stopTyping();

    sendMessage(
      chatId,
      { receiverId: participant._id, content: text, messageType: 'text' },
      refusal => {
        showBanner(refusal.error);
        if (refusal.blocked) refreshBlock();
        // Give the words back unless something new has been typed.
        if (!draftRef.current) setDraft(text);
      },
      reason => showBanner(reason, ACTION_FAILED_TITLE),
    );
  }, [chatLocked, chatId, participant._id, refreshBlock, sendMessage, setDraft, showBanner, stopTyping]);

  // ── Edit / delete my own message (5 minutes, like WhatsApp) ─────────────────
  const startEditing = (msg: any) => {
    setEditingMessage(msg);
    setDraft(getMessageText(msg));
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const cancelEditing = () => {
    setEditingMessage(null);
    setDraft('');
  };

  const saveEdit = async () => {
    const msg = editingMessage;
    const text = draftRef.current.trim();
    if (!msg?._id || !text) return;
    if (text === getMessageText(msg).trim()) {
      cancelEditing();
      return;
    }
    const filterResult = filterMessage(text);
    if (filterResult.blocked) {
      showBanner(filterResult.reason);
      return;
    }
    cancelEditing();
    try {
      await editMessage(msg, text);
    } catch (err: any) {
      showBanner(apiErrorMessage(err, "Couldn't edit the message."), ACTION_FAILED_TITLE);
    }
  };

  const confirmDelete = (msg: any) => {
    const preview =
      msg.messageType === 'text' || !msg.messageType ? getMessageText(msg) : msg.fileName || 'File';
    Alert.alert(
      'Delete message?',
      `It will be deleted for everyone in this chat. They'll see "${DELETED_MESSAGE_TEXT}".\n\n${preview}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete for everyone',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteMessage(msg);
              if (editingMessage?._id === msg._id) cancelEditing();
            } catch (err: any) {
              showBanner(apiErrorMessage(err, "Couldn't delete the message."), ACTION_FAILED_TITLE);
            }
          },
        },
      ],
    );
  };

  const handlePin = async (msg: any) => {
    try {
      await togglePin(msg);
    } catch (err: any) {
      showBanner(apiErrorMessage(err, "Couldn't update the pinned message."), ACTION_FAILED_TITLE);
    }
  };

  // A send that never reached the server: try again (same clientMsgId) or drop it.
  const retrySend = (msg: any) => {
    const { deliveryStatus: _status, timestamp: _sentAt, ...fields } = msg;
    sendMessage(
      chatId,
      fields,
      refusal => {
        showBanner(refusal.error);
        if (refusal.blocked) refreshBlock();
      },
      reason => showBanner(reason, ACTION_FAILED_TITLE),
    );
  };

  const messageActions: MessageAction[] = useMemo(() => {
    const msg = actionMessage;
    if (msg?.deliveryStatus === 'failed' && String(msg.senderId) === String(me)) {
      return chatLocked
        ? [{ key: 'discard', label: 'Remove message', icon: 'trash-2', danger: true, onPress: () => discardMessage(msg) }]
        : [
            { key: 'retry', label: 'Try sending again', icon: 'refresh-cw', onPress: () => retrySend(msg) },
            { key: 'discard', label: 'Remove message', icon: 'trash-2', danger: true, onPress: () => discardMessage(msg) },
          ];
    }
    if (!msg?._id || msg.deletedAt) return [];
    const own = String(msg.senderId) === String(me);
    const now = Date.now();
    const actions: MessageAction[] = [];
    if (isClient) {
      actions.push({
        key: 'pin',
        label: msg.pinned ? 'Unpin message' : 'Pin message',
        icon: 'bookmark',
        onPress: () => handlePin(msg),
      });
    }
    if (own && !chatLocked && canChangeMessage(msg, me, 'edit', now, user?.id)) {
      actions.push({ key: 'edit', label: 'Edit message', icon: 'edit-2', onPress: () => startEditing(msg) });
    }
    if (own && !chatLocked && canChangeMessage(msg, me, 'delete', now, user?.id)) {
      actions.push({ key: 'delete', label: 'Delete message', icon: 'trash-2', danger: true, onPress: () => confirmDelete(msg) });
    }
    if (!own && msg.messageType !== 'system') {
      actions.push({
        key: 'report',
        label: 'Report message',
        icon: 'flag',
        danger: true,
        onPress: () =>
          setReportTarget({ type: 'message', chatId, messageId: String(msg._id), senderId: String(msg.senderId) }),
      });
    }
    return actions;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionMessage, chatLocked, isClient, me, user?.id]);

  const openActions = useCallback((msg: any) => setActionMessage(msg), []);

  // ── Attachments ─────────────────────────────────────────────────────────────
  const handleAttachment = async (file: { uri: string; name: string; type: string }) => {
    setAttachmentPickerVisible(false);
    setUploadingFile(true);
    try {
      const formData = new FormData();
      formData.append('file', {
        uri: file.uri,
        name: file.name,
        type: file.type || 'application/octet-stream',
      } as any);
      formData.append('chatId', chatId);
      formData.append('userId', me || '');

      const uploadRes = await uploadChatFileMutation.mutateAsync(formData);
      const serverFileUrl = uploadRes.url || (uploadRes as any).fileUrl;
      if (!serverFileUrl) {
        showBanner('File upload failed. Please try again.', ACTION_FAILED_TITLE);
        return;
      }

      // Same shape as the website: the file name is also the chat list's preview.
      sendMessage(
        chatId,
        {
          receiverId: participant._id,
          content: file.name,
          fileUrl: serverFileUrl,
          fileName: file.name,
          fileType: file.type,
          messageType: 'file',
        },
        refusal => showBanner(refusal.error),
        reason => showBanner(reason, ACTION_FAILED_TITLE),
      );
    } catch (err: any) {
      showBanner(apiErrorMessage(err, 'Network error while uploading file.'), ACTION_FAILED_TITLE);
    } finally {
      setUploadingFile(false);
    }
  };

  // ── Assign Job with payment gate ─────────────────────────────────────────────
  const runAssign = async () => {
    const jobIdToAssign = pinnedJob?.jobId;
    // A ref, not assignLoading: a second confirm dialog holds a stale copy of the state.
    if (!jobIdToAssign || assigningRef.current) return;
    assigningRef.current = true;
    setAssignLoading(true);
    try {
      // Pay Later job: escrow first, then the assignment.
      if (depositRequired) {
        await fundJobEscrow(jobIdToAssign);
        setPaymentOverride('escrow_funded');
      }
      await assignJobMutation.mutateAsync({
        chatId,
        jobId: jobIdToAssign,
        freelancerId: participant._id,
      });
      Alert.alert('🎉 Job Assigned!', `You've successfully assigned "${pinnedJob.jobTitle}" to ${displayName}.`);
    } catch (err: any) {
      // The job's escrow isn't funded: switch the button to "Deposit & Assign".
      if (err?.status === 402 && err?.data?.code === 'ESCROW_NOT_FUNDED') {
        setPaymentOverride(err.data.paymentStatus || 'pending_assignment');
      }
      Alert.alert('Assignment Failed', apiErrorMessage(err, 'Could not assign job. Please try again.'));
    } finally {
      assigningRef.current = false;
      setAssignLoading(false);
      refetchJob();
    }
  };

  const handleAssignPress = () => {
    // One assign (and one escrow order on Pay Later jobs) at a time.
    if (!pinnedJob || isAssigned || assigningRef.current) return;
    // Pay Later job: say what will be charged. Same pricing as the server's
    // escrow order (budget + 2% platform commission, rounded to paise).
    let depositNote = '';
    const budget = Number(pinnedJob.jobBudget);
    if (depositRequired && budget > 0) {
      const fee = Math.round(budget * 0.02 * 100) / 100;
      const symbol = getCurrencySymbol(pinnedJob.jobCurrency || 'INR');
      const fmt = (n: number) => `${symbol}${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
      depositNote = `\n\n${fmt(budget + fee)} (${fmt(budget)} budget + ${fmt(fee)} platform fee) will be held in escrow and released as milestones are approved.`;
    }
    Alert.alert(
      depositRequired ? 'Deposit & Assign' : 'Assign Job',
      `Are you sure you want to assign "${pinnedJob.jobTitle}" to ${displayName}?${depositNote}\n\nThis will move the job to "In Progress" and the freelancer will be notified. This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: depositRequired ? 'Deposit & Assign' : 'Yes, Assign Job', onPress: runAssign },
      ],
    );
  };

  // ── Render message ───────────────────────────────────────────────────────────
  const renderMessage = useCallback(({ item, index }: { item: any; index: number }) => {
    // Scheduled-call card: live details, Join / Reschedule / Cancel.
    if (item.messageType === 'scheduled_call' && item.scheduledCallId) {
      return (
        <ScheduledCallCard
          chatId={chatId}
          callId={item.scheduledCallId}
          onJoin={inCall ? undefined : startCall}
        />
      );
    }
    const isOwn = String(item.senderId) === String(me);
    const date = new Date(item.timestamp);
    const showDate =
      index === 0 ||
      new Date(messages[index - 1]?.timestamp).toDateString() !== date.toDateString();
    return (
      <>
        {showDate && (
          <View style={styles.dateRow}>
            <Text style={styles.dateText}>{dayLabel(date)}</Text>
          </View>
        )}
        <MessageBubble
          message={item}
          isOwn={isOwn}
          otherUserId={participant._id}
          otherUserName={displayName}
          searchTerm={term}
          isCurrentMatch={currentMatch >= 0 && matchingIndices[currentMatch] === index}
          onLongPress={openActions}
        />
      </>
    );
  }, [me, messages, participant._id, displayName, term, currentMatch, matchingIndices, openActions, chatId, inCall, startCall]);

  // ── Footer: frozen note + review ─────────────────────────────────────────────
  const ListFooter = useMemo(() => (
    <View>
      {chatLocked && (
        <View style={styles.systemNote}>
          <Text style={styles.systemNoteLabel}>System Message</Text>
          <Text style={styles.systemNoteText}>
            This chat is temporarily locked due to an active dispute. Our moderation team is currently reviewing the case to ensure a fair resolution. Communication will resume once resolved.
          </Text>
        </View>
      )}

      {/* Review after completion */}
      {pinnedJob?.jobStatus === 'completed' && (
        <ReviewForm
          jobId={pinnedJob.jobId}
          reviewedUserId={participant._id}
          reviewedUserName={displayName}
          pinnedJob={pinnedJob}
        />
      )}

      <View style={styles.footerSpacer} />
    </View>
  ), [chatLocked, pinnedJob, participant._id, displayName]);

  return (
    <View style={styles.container}>
      {/* Header: name + online status, actions on the right */}
      <ScreenHeader
        center={
          // Photo or initials, name and the online dot (tap: chat info).
          <TouchableOpacity
            style={styles.headerCenter}
            onPress={() => setParticipantSheetVisible(true)}
            accessibilityRole="button"
            accessibilityLabel={`${displayName}, ${isOtherOnline ? 'online' : 'offline'}. Chat info`}>
            {headerImage ? (
              <Image source={{ uri: headerImage }} style={styles.headerAvatar} />
            ) : (
              <View style={[styles.headerAvatar, { backgroundColor: Colors.accentNavy }]}>
                <Text style={styles.headerAvatarText}>{headerInitials(displayName)}</Text>
              </View>
            )}
            <View style={styles.headerNameWrap}>
              <Text style={styles.headerName} numberOfLines={1}>{displayName}</Text>
              <View style={styles.headerOnlineRow}>
                <View style={[styles.headerOnlineDot, { backgroundColor: isOtherOnline ? Colors.success : Colors.gray300 }]} />
                <Text style={styles.headerOnlineLabel} numberOfLines={1}>
                  {isTyping ? 'typing...' : isOtherOnline ? 'Online' : 'Offline'}
                </Text>
              </View>
            </View>
          </TouchableOpacity>
        }
        right={
          <>
            {/* Milestones + Call + Three-dot */}
            {isAssigned && jobIdForMilestones && (
              compactHeader ? (
                <HeaderIconButton icon="layers" label="Milestones" onPress={() => setMilestoneSheetVisible(true)} />
              ) : (
                <TouchableOpacity
                  style={styles.milestonesBtn}
                  onPress={() => setMilestoneSheetVisible(true)}
                  accessibilityRole="button"
                >
                  <Icon name="layers" size={14} color={Colors.accentNavy} />
                  <Text style={styles.milestonesBtnText}>Milestones</Text>
                </TouchableOpacity>
              )
            )}

            {/* Call now / schedule. Calls start audio; the camera can be turned on mid-call. */}
            {!blockState.isBlocked && (
              <HeaderIconButton icon="phone" label="Call" onPress={() => setCallMenuOpen(true)} />
            )}

            {/* Three-dot → opens Chat Info bottom sheet */}
            <HeaderIconButton icon="more-vertical" label="Chat info" onPress={() => setParticipantSheetVisible(true)} />
          </>
        }
      />

      {/* Pinned Job Bar */}
      <PinnedJobBar
        pinnedJob={pinnedJob}
        assigned={isAssigned}
        assignLabel={depositRequired ? 'Deposit & Assign' : 'Assign Job'}
        onAssignPress={handleAssignPress}
      />

      {/* Assign loading overlay */}
      {assignLoading && (
        <View style={styles.assignOverlay}>
          <ActivityIndicator size="small" color={Colors.accent} />
          <Text style={styles.assignOverlayText}>Assigning…</Text>
        </View>
      )}

      {/* Deposit required (Pay Later job) */}
      {isClient && !isAssigned && depositRequired && (
        <View style={styles.depositBanner}>
          <Icon name="alert-triangle" size={16} color={Colors.accent} />
          <View style={styles.flex}>
            <Text style={styles.depositTitle}>Deposit Required to Assign</Text>
            <Text style={styles.depositText}>
              You posted this job with Pay Later. Fund deposit by matching the budget to release this assignment.
            </Text>
          </View>
        </View>
      )}

      {/* Escrow balance (client, once assigned) */}
      {isClient && isAssigned && !!jobIdForMilestones && (
        <EscrowBalanceBar jobId={jobIdForMilestones} currency={pinnedJob?.jobCurrency || 'INR'} />
      )}

      {/* Pinned messages */}
      {pinnedMessages.length > 0 && (
        <View style={styles.pinnedBar}>
          <Icon name="bookmark" size={14} color={Colors.accentDark} />
          <View style={styles.flex}>
            <Text style={styles.pinnedTitle}>
              Pinned {pinnedMessages.length > 1 ? `(${pinnedMessages.length})` : ''}
            </Text>
            <ScrollView style={styles.pinnedList} nestedScrollEnabled>
              {pinnedMessages.map(pm => (
                <View key={String(pm._id)} style={styles.pinnedRow}>
                  <TouchableOpacity style={styles.flex} onPress={() => scrollToMessage(pm)}>
                    <Text style={styles.pinnedText} numberOfLines={1}>
                      {getMessageText(pm) || pm.fileName || 'Attachment'}
                    </Text>
                  </TouchableOpacity>
                  {isClient && (
                    <TouchableOpacity onPress={() => handlePin(pm)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Text style={styles.pinnedUnpin}>Unpin</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      )}

      {/* Search inside the chat */}
      {searchOpen && (
        <View style={styles.searchBar}>
          <Icon name="search" size={15} color={Colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search messages"
            placeholderTextColor={Colors.textMuted}
            value={searchTerm}
            onChangeText={setSearchTerm}
            autoFocus
            returnKeyType="search"
          />
          {!!term && (
            <Text style={styles.searchCount}>
              {matchingIndices.length > 0 ? `${currentMatch + 1} of ${matchingIndices.length}` : 'No matches'}
            </Text>
          )}
          <TouchableOpacity onPress={() => stepMatch(-1)} disabled={!matchingIndices.length} style={styles.searchBtn}>
            <Icon name="chevron-up" size={18} color={Colors.accentNavy} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => stepMatch(1)} disabled={!matchingIndices.length} style={styles.searchBtn}>
            <Icon name="chevron-down" size={18} color={Colors.accentNavy} />
          </TouchableOpacity>
          <TouchableOpacity onPress={closeSearch} style={styles.searchBtn}>
            <Icon name="x" size={18} color={Colors.textMuted} />
          </TouchableOpacity>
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
            extraData={`${term}-${currentMatch}`}
            keyExtractor={(item, index) => String(item.clientMsgId || item._id || index)}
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
            onContentSizeChange={() => {
              // Only the first layout jumps to the end; later jumps would fight
              // the pinned bar and search.
              if (!didInitialScrollRef.current && messages.length > 0) {
                didInitialScrollRef.current = true;
                flatListRef.current?.scrollToEnd({ animated: false });
              }
            }}
            onScrollToIndexFailed={info => {
              // The row isn't laid out yet: get close, then aim again.
              flatListRef.current?.scrollToOffset({
                offset: info.averageItemLength * info.index,
                animated: false,
              });
              setTimeout(() => {
                flatListRef.current?.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.5 });
              }, 150);
            }}
          />
        )}

        {/* Typing indicator */}
        <TypingIndicator visible={isTyping} />

        {/* Restriction / error banner */}
        {!!restrictionError && (
          <View style={styles.restrictionBanner}>
            <Icon name="alert-triangle" size={15} color={Colors.error} />
            <View style={styles.flex}>
              <Text style={styles.restrictionTitle}>{bannerTitle}</Text>
              <Text style={styles.restrictionText}>{restrictionError}</Text>
            </View>
            <TouchableOpacity
              onPress={() => setRestrictionError(null)}
              hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
              accessibilityLabel="Dismiss"
            >
              <Icon name="x" size={16} color={Colors.error} />
            </TouchableOpacity>
          </View>
        )}

        {chatLocked ? (
          <View style={styles.frozenBar}>
            <Icon name="lock" size={15} color="#92400E" />
            <Text style={styles.frozenTitle}>Conversation Frozen</Text>
            <View style={styles.frozenTag}>
              <Text style={styles.frozenTagText}>Under Review</Text>
            </View>
          </View>
        ) : blockState.isBlocked ? (
          <View style={styles.blockedBar}>
            {blockState.blockedByMe ? (
              <>
                <Text style={styles.blockedText}>
                  You blocked {displayName}. You can't message or call each other.
                </Text>
                <TouchableOpacity
                  style={styles.unblockBtn}
                  onPress={() => blockState.unblock.mutate()}
                  disabled={blockState.unblock.isPending}
                >
                  <Text style={styles.unblockText}>
                    {blockState.unblock.isPending ? 'Unblocking…' : 'Unblock'}
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <Text style={styles.blockedText}>You can't reply to this conversation.</Text>
            )}
          </View>
        ) : (
          <>
            {!!editingMessage && (
              <View style={styles.editBanner}>
                <Icon name="edit-2" size={15} color={Colors.accentNavy} />
                <View style={styles.flex}>
                  <Text style={styles.editTitle}>Editing message</Text>
                  <Text style={styles.editPreview} numberOfLines={1}>{getMessageText(editingMessage)}</Text>
                </View>
                <TouchableOpacity onPress={cancelEditing} hitSlop={{ top: 13, bottom: 13, left: 13, right: 13 }}>
                  <Icon name="x" size={18} color={Colors.textMuted} />
                </TouchableOpacity>
              </View>
            )}

            {/* Input Bar */}
            <View style={styles.inputBar}>
              <TouchableOpacity
                style={styles.attachBtn}
                onPress={() => setAttachmentPickerVisible(true)}
                disabled={uploadingFile}
              >
                {uploadingFile ? (
                  <ActivityIndicator size="small" color={Colors.accentNavy} />
                ) : (
                  <Icon name="paperclip" size={20} color={Colors.textMuted} />
                )}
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
                placeholder={editingMessage ? 'Edit your message...' : 'Type your message...'}
                placeholderTextColor={Colors.textMuted}
                value={inputText}
                onChangeText={handleInputChange}
                onFocus={() => setEmojiPickerVisible(false)}
                multiline
                maxLength={2000}
              />
              <TouchableOpacity
                style={[styles.sendBtn, !inputText.trim() && styles.sendBtnDisabled]}
                onPress={editingMessage ? saveEdit : handleSend}
                disabled={!inputText.trim()}
                hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
              >
                <Icon name={editingMessage ? 'check' : 'send'} size={16} color={Colors.white} />
              </TouchableOpacity>
            </View>

            {/* Emoji picker bottom tray */}
            {emojiPickerVisible && (
              <View style={[styles.emojiPickerContainer, { height: Math.min(250, Math.round(windowHeight * 0.35)) }]}>
                <FlatList
                  data={EMOJIS}
                  numColumns={8}
                  keyExtractor={(_, index) => index.toString()}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={styles.emojiItem}
                      onPress={() => setDraft(draftRef.current + item)}
                    >
                      <Text style={styles.emojiText}>{item}</Text>
                    </TouchableOpacity>
                  )}
                  contentContainerStyle={styles.emojiListContent}
                  keyboardShouldPersistTaps="handled"
                />
              </View>
            )}
          </>
        )}
      </KeyboardAvoidingView>

      {/* Long-press actions */}
      <MessageActionSheet
        visible={!!actionMessage && messageActions.length > 0}
        preview={actionMessage ? getMessageText(actionMessage) || actionMessage.fileName : ''}
        actions={messageActions}
        onClose={() => setActionMessage(null)}
      />

      {/* Phone button menu */}
      <MessageActionSheet
        visible={callMenuOpen}
        actions={[
          ...(inCall ? [] : [{ key: 'call', label: 'Call now', icon: 'phone', onPress: startCall }]),
          { key: 'schedule', label: 'Schedule call', icon: 'calendar', onPress: () => setSchedulingCall(true) },
        ]}
        onClose={() => setCallMenuOpen(false)}
      />
      <ScheduleCallDialog
        visible={schedulingCall}
        chatId={chatId}
        withName={displayName}
        onClose={() => setSchedulingCall(false)}
      />
      <MeetingRecapsSheet
        visible={recapsOpen}
        chatId={chatId}
        withName={displayName}
        onJoin={
          inCall
            ? undefined
            : () => {
                setRecapsOpen(false);
                startCall();
              }
        }
        onClose={() => setRecapsOpen(false)}
      />

      <ReportDialog
        visible={!!reportTarget}
        target={reportTarget}
        subjectName={displayName}
        onClose={() => setReportTarget(null)}
        onBlocked={refreshBlock}
      />

      {/* Participant Sheet */}
      <ChatParticipantSheet
        visible={participantSheetVisible}
        onClose={() => setParticipantSheetVisible(false)}
        participant={participant}
        displayName={displayName}
        chatId={chatId}
        pinnedJob={pinnedJob}
        myRole={user?.role || 'freelancer'}
        onSearchMessages={() => {
          setParticipantSheetVisible(false);
          setSearchOpen(true);
        }}
        onOpenRecaps={() => {
          setParticipantSheetVisible(false);
          setRecapsOpen(true);
        }}
        onReportUser={() => {
          setParticipantSheetVisible(false);
          setReportTarget({ type: 'user', userId: String(participant._id) });
        }}
        blockedByMe={blockState.blockedByMe}
        onToggleBlock={() => {
          setParticipantSheetVisible(false);
          if (blockState.blockedByMe) blockState.unblock.mutate();
          else blockState.confirmBlock(displayName);
        }}
      />

      {/* Attachment Picker */}
      <AttachmentPicker
        visible={attachmentPickerVisible}
        onClose={() => setAttachmentPickerVisible(false)}
        onPick={handleAttachment}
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
          otherUserName={displayName}
        />
      )}
    </View>
  );
}

const headerInitials = (name: string) => {
  const parts = (name || 'U').trim().split(/\s+/);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2)).toUpperCase();
};

const styles = StyleSheet.create({
  headerCenter: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  headerAvatar: { width: 38, height: 38, borderRadius: 19, justifyContent: 'center', alignItems: 'center' },
  headerAvatarText: { color: Colors.white, fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.bold },
  headerNameWrap: { flexShrink: 1 },
  headerName: { fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.semibold, color: Colors.text },
  headerOnlineRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  headerOnlineDot: { width: 7, height: 7, borderRadius: 4 },
  headerOnlineLabel: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.gray500 },
  container: {
    flex: 1,
    backgroundColor: Colors.primaryLight,
  },
  flex: {
    flex: 1,
  },
  milestonesBtn: {
    minHeight: 36,
    marginRight: 2,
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
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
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
  footerSpacer: {
    height: 12,
  },
  dateRow: {
    alignItems: 'center',
    marginVertical: 10,
  },
  dateText: {
    fontFamily: Fonts.family,
    fontSize: 11,
    color: Colors.textSecondary,
    backgroundColor: Colors.gray100,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    overflow: 'hidden',
  },
  systemNote: {
    alignSelf: 'center',
    maxWidth: '90%',
    marginVertical: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    backgroundColor: '#EEF2FF',
  },
  systemNoteLabel: {
    fontFamily: Fonts.family,
    fontSize: 11,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
    marginBottom: 4,
  },
  systemNoteText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    lineHeight: 17,
    color: Colors.textSecondary,
  },
  depositBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: Spacing.base,
    paddingVertical: 8,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
  },
  depositTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  depositText: {
    fontFamily: Fonts.family,
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  pinnedBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: Spacing.base,
    paddingVertical: 8,
    backgroundColor: '#FFF4EE',
    borderBottomWidth: 1,
    borderBottomColor: '#FFD8C7',
  },
  pinnedTitle: {
    fontFamily: Fonts.family,
    fontSize: 11,
    fontWeight: Typography.semibold,
    color: Colors.accentDark,
    marginBottom: 2,
  },
  pinnedList: {
    maxHeight: 66,
  },
  pinnedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 22,
  },
  pinnedText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.text,
  },
  pinnedUnpin: {
    fontFamily: Fonts.family,
    fontSize: 11,
    fontWeight: Typography.semibold,
    color: Colors.accentDark,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.base,
    minHeight: 44,
    backgroundColor: '#EEF2F8',
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    paddingVertical: 6,
  },
  searchCount: {
    fontFamily: Fonts.family,
    fontSize: 11,
    color: Colors.accentNavy,
  },
  searchBtn: {
    minWidth: 40,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restrictionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: Spacing.sm,
    marginBottom: 6,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
  },
  restrictionTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: '#B91C1C',
  },
  restrictionText: {
    fontFamily: Fonts.family,
    fontSize: 11,
    color: Colors.error,
    marginTop: 1,
  },
  frozenBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: Spacing.base,
    paddingVertical: 14,
    backgroundColor: '#FFFBEB',
    borderTopWidth: 1,
    borderTopColor: '#FDE68A',
  },
  frozenTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: '#92400E',
  },
  frozenTag: {
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  frozenTagText: {
    fontFamily: Fonts.family,
    fontSize: 11,
    color: '#92400E',
  },
  blockedBar: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing.base,
    paddingVertical: 14,
    backgroundColor: Colors.primaryLight,
    borderTopWidth: 1,
    borderTopColor: Colors.gray200,
  },
  blockedText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  unblockBtn: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.gray300,
    backgroundColor: Colors.white,
  },
  unblockText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  editBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing.base,
    paddingVertical: 8,
    backgroundColor: '#EEF2F8',
    borderTopWidth: 1,
    borderTopColor: Colors.gray200,
  },
  editTitle: {
    fontFamily: Fonts.family,
    fontSize: 11,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
  },
  editPreview: {
    fontFamily: Fonts.family,
    fontSize: 11,
    color: Colors.textSecondary,
  },
});

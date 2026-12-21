/**
 * ConversationCard — single row in the conversation list
 * Privacy-aware: client names shown as initials to freelancers
 */
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { getPrivacyAwareName, getInitials, formatDate } from '../../utils/chatUtils';
import { useAuthStore } from '../../store/authStore';
import { useActingUserId } from '../../hooks/useAccount';
import { useChatStore } from '../../store/chatStore';
import { DELETED_MESSAGE_TEXT, getMessageText, resolveFileUrl } from '../../utils/chatMessages';

interface Props {
  conversation: any;
  onPress: () => void;
}

const AVATAR_COLORS = ['#1B365D', '#FF6B35', '#2C4A7F', '#E85A1A', '#0F213F', '#4A7FBB'];

function getAvatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash += name.charCodeAt(i);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export default function ConversationCard({ conversation, onPress }: Props) {
  const { user } = useAuthStore();
  const me = useActingUserId();
  const { unreadCounts, onlineUsers } = useChatStore();

  const participant = conversation.participantDetails?.[0];
  const displayName = getPrivacyAwareName(
    {
      name: participant?.name,
      role: participant?.role,
    },
    user?.role as any,
  );
  const initials = getInitials(displayName);
  const avatarColor = getAvatarColor(displayName);
  const isOnline = !!onlineUsers[participant?._id ?? ''];
  const unread = unreadCounts[conversation._id] ?? 0;

  // The list endpoint sends only `lastMessage`; `messages` is for older cached shapes.
  const lastMessage =
    conversation.lastMessage || conversation.messages?.[conversation.messages.length - 1];
  const lastMessagePreview = !lastMessage
    ? 'No messages yet'
    : lastMessage.deletedAt
    ? DELETED_MESSAGE_TEXT
    : lastMessage.messageType === 'job_share'
    ? 'Shared a job'
    : lastMessage.messageType === 'file' || lastMessage.messageType === 'image'
    ? `${lastMessage.messageType === 'image' ? 'Photo' : 'File'}: ${lastMessage.fileName || getMessageText(lastMessage) || 'attachment'}`
    : getMessageText(lastMessage).substring(0, 50) || 'No messages yet';

  const isOwnMessage = String(lastMessage?.senderId) === String(me);
  const profileImage = resolveFileUrl(participant?.profileImage);
  const preview = isOwnMessage ? `You: ${lastMessagePreview}` : lastMessagePreview;

  const timestamp = conversation.lastMessageAt || conversation.createdAt;

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.75}>
      {/* Avatar */}
      <View style={[styles.avatarContainer, { backgroundColor: avatarColor }]}>
        {profileImage ? (
          <Image source={{ uri: profileImage }} style={styles.avatarImage} />
        ) : (
          <Text style={styles.avatarText}>{initials}</Text>
        )}
        {isOnline && <View style={styles.onlineDot} />}
      </View>

      {/* Content */}
      <View style={styles.content}>
        <View style={styles.topRow}>
          <Text style={styles.name} numberOfLines={1}>
            {displayName}
          </Text>
          <Text style={styles.time}>{formatDate(timestamp)}</Text>
        </View>

        <Text style={styles.jobTitle} numberOfLines={1}>
          {conversation.jobTitle || 'General Chat'}
        </Text>

        <View style={styles.bottomRow}>
          <Text style={[styles.preview, unread > 0 && styles.previewUnread]} numberOfLines={1}>
            {preview}
          </Text>
          {unread > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  avatarImage: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingVertical: 14,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  avatarContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  avatarText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
  },
  onlineDot: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: Colors.success,
    borderWidth: 2,
    borderColor: Colors.white,
  },
  content: {
    flex: 1,
    marginLeft: 12,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  name: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.semibold,
    color: Colors.text,
    flex: 1,
    marginRight: 8,
  },
  time: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textMuted,
  },
  jobTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.accent,
    fontWeight: Typography.medium,
    marginBottom: 3,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  preview: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    flex: 1,
    marginRight: 8,
  },
  previewUnread: {
    color: Colors.text,
    fontFamily: Fonts.family,
    fontWeight: Typography.semibold,
  },
  badge: {
    backgroundColor: Colors.accent,
    borderRadius: BorderRadius.full,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 5,
  },
  badgeText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: 11,
    fontWeight: Typography.bold,
  },
});

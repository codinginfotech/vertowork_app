/**
 * MessagesScreen — conversation list (replaces placeholder)
 * Shows all conversations with search, unread badges, online status
 */
import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { useAuthStore } from '../../store/authStore';
import { useChatStore } from '../../store/chatStore';
import { useChatList } from '../../hooks/useChat';
import { useSocket } from '../../hooks/useSocket';
import ConversationCard from '../../components/chat/ConversationCard';
import NewConversationSheet, { useChatRequests } from '../../components/chat/NewConversationSheet';
import { getPrivacyAwareName } from '../../utils/chatUtils';

export default function MessagesScreen() {
  const navigation = useNavigation<any>();
  const { user } = useAuthStore();

  // Initialize socket connection when Messages screen mounts
  useSocket();

  const { data: conversations = [], isLoading, refetch, isRefetching } = useChatList();
  const [search, setSearch] = useState('');
  const [newConversationOpen, setNewConversationOpen] = useState(false);
  const { data: pendingRequests = [] } = useChatRequests();

  const filtered = search.trim()
    ? conversations.filter(conv => {
        const participant = conv.participantDetails?.[0];
        const name = getPrivacyAwareName(
          { name: participant?.name, role: participant?.role },
          user?.role as any,
        );
        const jobTitle = conv.jobTitle || participant?.title || '';
        return (
          name.toLowerCase().includes(search.toLowerCase()) ||
          jobTitle.toLowerCase().includes(search.toLowerCase())
        );
      })
    : conversations;

  /**
   * Website rule (ConversationList.tsx): a chat is pinned to the top once its
   * project has actually been assigned; chats still in the discussion phase
   * stay in the list below. Within each group, most recent activity first.
   */
  const isPinnedChat = (c: any) => !!c.isAssigned && c.jobStatus !== 'completed';

  const byRecency = (a: any, b: any) =>
    new Date(b.lastMessageAt || 0).getTime() -
    new Date(a.lastMessageAt || 0).getTime();

  const sections = React.useMemo(() => {
    const pinned = filtered.filter(isPinnedChat).sort(byRecency);
    const discussions = filtered.filter(c => !isPinnedChat(c)).sort(byRecency);
    const out: Array<{type: 'header'; id: string; label: string; count: number} | {type: 'chat'; id: string; chat: any}> = [];
    if (pinned.length) {
      out.push({type: 'header', id: 'h-assigned', label: 'Assigned projects', count: pinned.length});
      pinned.forEach(c => out.push({type: 'chat', id: c._id, chat: c}));
    }
    if (discussions.length) {
      if (pinned.length) {
        out.push({type: 'header', id: 'h-discussions', label: 'Discussions', count: discussions.length});
      }
      discussions.forEach(c => out.push({type: 'chat', id: c._id, chat: c}));
    }
    return out;
  }, [filtered]);

  const handleConversationPress = useCallback((conversation: any) => {
    const participant = conversation.participantDetails?.[0];
    navigation.navigate('ChatDetail', {
      chatId: conversation._id,
      otherUserId: participant?._id,
      otherUserName: participant?.name,
      jobId: conversation.jobId,
      conversation,
    });
  }, [navigation]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle} numberOfLines={1}>Messages</Text>
        <TouchableOpacity
          style={styles.composeBtn}
          onPress={() => setNewConversationOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="New conversation">
          <Icon name="edit" size={18} color={Colors.accentNavy} />
          {pendingRequests.length > 0 && (
            <View style={styles.requestBadge}>
              <Text style={styles.requestBadgeText}>{pendingRequests.length}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* Body: centred and capped on tablets */}
      <View style={styles.body}>
      {/* Search bar */}
      <View style={styles.searchWrapper}>
        <Icon name="search" size={16} color={Colors.textMuted} style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search conversations..."
          placeholderTextColor={Colors.textMuted}
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      </View>

      {/* Conversation list */}
      {isLoading ? (
        <View style={styles.loadingCenter}>
          <ActivityIndicator size="large" color={Colors.accentNavy} />
          <Text style={styles.loadingText}>Loading conversations...</Text>
        </View>
      ) : (
        <FlatList
          data={sections}
          keyExtractor={item => item.id}
          renderItem={({ item }) =>
            item.type === 'header' ? (
              <View style={styles.sectionHeader}>
                {item.label === 'Assigned projects' && (
                  <Icon name="bookmark" size={11} color={Colors.accent} />
                )}
                <Text style={styles.sectionHeaderText}>{item.label}</Text>
                <Text style={styles.sectionHeaderCount}>{item.count}</Text>
              </View>
            ) : (
              <ConversationCard
                conversation={item.chat}
                onPress={() => handleConversationPress(item.chat)}
              />
            )
          }
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={refetch}
              colors={[Colors.accentNavy]}
              tintColor={Colors.accentNavy}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <View style={styles.emptyIconWrapper}>
                <Icon name="message-square" size={40} color={Colors.accent} />
              </View>
              <Text style={styles.emptyTitle}>
                {search ? 'No conversations found' : 'No messages yet'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {search
                  ? 'Try a different search term'
                  : `Your conversations with ${user?.role === 'client' ? 'freelancers' : 'clients'} will appear here.`}
              </Text>
            </View>
          }
          showsVerticalScrollIndicator={false}
          contentContainerStyle={sections.length === 0 ? styles.emptyFlex : undefined}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        />
      )}
      </View>
      <NewConversationSheet
        visible={newConversationOpen}
        onClose={() => setNewConversationOpen(false)}
        onConversationCreated={(chatId, request, otherUserId) => {
          setNewConversationOpen(false);
          navigation.navigate('ChatDetail', {
            chatId,
            otherUserId: otherUserId || '',
            // Not request.fromUserId: that is the sender's email. The header
            // takes the (privacy-aware) name from the chat list.
            otherUserName: '',
          });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  requestBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.accent,
  },
  requestBadgeText: {
    fontFamily: Fonts.family,
    fontSize: 10,
    fontWeight: '700',
    color: Colors.white,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.lg,
    paddingTop: 12,
    paddingBottom: 6,
    backgroundColor: Colors.primaryLight,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  sectionHeaderText: {
    fontFamily: Fonts.family,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: Colors.textMuted,
  },
  sectionHeaderCount: {
    fontFamily: Fonts.family,
    fontSize: 10,
    fontWeight: '600',
    color: Colors.gray300,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: 14,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  headerTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.xl,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  body: {
    flex: 1,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  composeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.gray100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.gray100,
    marginHorizontal: Spacing.base,
    marginVertical: 10,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    paddingVertical: 0,
  },
  loadingCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textMuted,
  },
  emptyFlex: {
    flex: 1,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    gap: 12,
    paddingTop: 80,
  },
  emptyIconWrapper: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.accentGlow,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  emptyTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.text,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
});

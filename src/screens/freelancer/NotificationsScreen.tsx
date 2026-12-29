import React, {useRef, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Animated,
  useWindowDimensions,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import {useNavigation} from '@react-navigation/native';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {useAuthStore} from '../../store/authStore';
import ScreenHeader from '../../components/common/ScreenHeader';
import {
  useNotificationsList,
  useMarkNotificationAsRead,
  useMarkAllNotificationsAsRead,
  useDeleteNotification,
  type Notification,
} from '../../hooks/useNotifications';
import { apiErrorMessage } from '../../utils/errors';

// Helper to format time ago
const formatTimeAgo = (dateStr: string) => {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diffMs / 60000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);

  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days === 1) return '1d ago';
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString('en-IN', {day: 'numeric', month: 'short'});
};

/** Animated wrapper for each notification row */
function AnimatedNotificationRow({
  children,
  index,
}: {
  children: React.ReactNode;
  index: number;
}) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  React.useEffect(() => {
    const delay = index * 60;
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 300,
        delay,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 70,
        friction: 10,
        delay,
        useNativeDriver: true,
      }),
    ]).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View
      style={{opacity: fadeAnim, transform: [{translateY: slideAnim}]}}>
      {children}
    </Animated.View>
  );
}

const getIconConfig = (type: string) => {
  switch (type) {
    case 'message':
      return {name: 'message-square', color: '#3b82f6', bg: '#eff6ff'};
    case 'missed_call':
      return {name: 'phone-missed', color: '#ef4444', bg: '#fef2f2'};
    case 'scheduled_call':
      return {name: 'calendar', color: '#FF6B35', bg: '#fff4ee'};
    case 'job_invite':
      return {name: 'mail', color: '#a855f7', bg: '#f3e8ff'};
    case 'proposal_update':
      return {name: 'check-circle', color: '#22c55e', bg: '#f0fdf4'};
    case 'recommended_job':
      return {name: 'zap', color: '#eab308', bg: '#fef9c3'};
    case 'payment':
      return {name: 'dollar-sign', color: '#10b981', bg: '#ecfdf5'};
    case 'review':
      return {name: 'star', color: '#f59e0b', bg: '#fffbeb'};
    case 'contract':
      return {name: 'briefcase', color: '#1B365D', bg: '#eef2f7'};
    default:
      return {name: 'bell', color: '#64748b', bg: '#f8fafc'};
  }
};

/** One notification row. A module-level component, so rows keep their identity (and do not replay the entry animation) across re-renders. */
function NotifRow({
  item,
  index,
  onPress,
  onDelete,
  deleteDisabled,
}: {
  item: Notification;
  index: number;
  onPress: (item: Notification) => void;
  onDelete: (id: string) => void;
  deleteDisabled: boolean;
}) {
  const icon = getIconConfig(item.type);
  const pressScale = useRef(new Animated.Value(1)).current;

  const onPressIn = () => {
    Animated.spring(pressScale, {
      toValue: 0.98,
      tension: 80,
      friction: 6,
      useNativeDriver: true,
    }).start();
  };
  const onPressOut = () => {
    Animated.spring(pressScale, {
      toValue: 1,
      tension: 60,
      friction: 7,
      useNativeDriver: true,
    }).start();
  };

  return (
    <AnimatedNotificationRow index={index}>
      <TouchableOpacity
        activeOpacity={1}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={() => onPress(item)}>
        <Animated.View
          style={[
            styles.itemCard,
            !item.isRead && styles.itemCardUnread,
            {transform: [{scale: pressScale}]},
          ]}>
          {/* Unread left border accent */}
          {!item.isRead && <View style={styles.unreadAccent} />}

          {/* Left Indicator and Icon */}
          <View style={styles.leftCol}>
            {!item.isRead && <View style={styles.unreadDot} />}
            <View style={[styles.iconWrap, {backgroundColor: icon.bg}]}>
              <Icon name={icon.name} size={16} color={icon.color} />
            </View>
          </View>

          {/* Content */}
          <View style={styles.contentCol}>
            <Text style={[styles.title, !item.isRead && styles.titleUnread]}>
              {item.title}
            </Text>
            <Text style={styles.body}>{item.body}</Text>
            <Text style={styles.time}>{formatTimeAgo(item.createdAt)}</Text>
          </View>

          {/* Delete button */}
          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={() => onDelete(item._id)}
            disabled={deleteDisabled}
            hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
            <Icon name="trash-2" size={14} color={Colors.textMuted} />
          </TouchableOpacity>
        </Animated.View>
      </TouchableOpacity>
    </AnimatedNotificationRow>
  );
}

export default function NotificationsScreen() {
  const navigation = useNavigation<any>();
  const {width} = useWindowDimensions();
  const isWide = width >= 600;
  const {user} = useAuthStore();

  const {data: notifications = [], isLoading, isError, refetch} = useNotificationsList(user?.id);
  // Local state: isLoading stays false during a pull-to-refresh refetch.
  const [refreshing, setRefreshing] = useState(false);
  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  };
  const markAsRead = useMarkNotificationAsRead();
  const markAllAsRead = useMarkAllNotificationsAsRead();
  const deleteNotif = useDeleteNotification();

  const unreadCount = notifications.filter(n => !n.isRead).length;

  // Header fade-in
  const headerFade = useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    Animated.timing(headerFade, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleMarkAllAsRead = () => {
    if (unreadCount === 0) return;
    markAllAsRead.mutate(undefined);
  };

  // This screen is shared by both roles. Every destination must respect the
  // signed-in role — sending a client into FreelancerHome showed them the
  // freelancer tab bar (including "Bids", which clients do not have).
  const isClient = user?.role === 'client';
  const homeRoute = isClient ? 'ClientHome' : 'FreelancerHome';

  // popTo: go back to the home screen already in the stack instead of pushing
  // another copy of the tab navigator on top of Notifications.
  const goHome = (tab: string = 'Overview') =>
    navigation.popTo(homeRoute as never, {screen: tab} as never);

  const handleBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      goHome('Overview');
    }
  };

  const handleNotificationPress = async (item: Notification) => {
    if (!item.isRead) {
      markAsRead.mutate(item._id);
    }
    const meta = item.meta || {};
    switch (item.type) {
      case 'message':
      case 'missed_call':
      case 'scheduled_call':
        if (meta.chatId) {
          navigation.navigate('ChatDetail', {
            chatId: meta.chatId,
            otherUserId: item.senderId?._id || '',
            otherUserName: item.senderId?.name || 'User',
            jobId: meta.jobId || undefined,
          });
        } else {
          goHome('Messages');
        }
        break;
      case 'job_invite':
        // Clients do not browse jobs — send them to their own job list.
        if (isClient) {
          goHome('Current');
        } else if (meta.jobId) {
          navigation.navigate('FreelancerSearch', {jobId: meta.jobId});
        } else {
          navigation.navigate('FreelancerSearch');
        }
        break;
      case 'proposal_update':
        // A client's "proposal update" means applicants on their job.
        if (isClient) {
          goHome('Current');
        } else {
          goHome('Bids');
        }
        break;
      case 'recommended_job':
        if (isClient) {
          goHome('Current');
        } else if (meta.jobId) {
          navigation.navigate('FreelancerSearch', {jobId: meta.jobId});
        } else {
          navigation.navigate('FreelancerSearch');
        }
        break;
      case 'payment':
        if (isClient) {
          navigation.navigate('ClientWallet');
        } else {
          navigation.navigate('PaymentCenter', {initialTab: 'overview'});
        }
        break;
      case 'review':
        if (isClient) {
          goHome('Completed');
        } else {
          navigation.navigate('FreelancerProfile');
        }
        break;
      // Job assigned, milestone added: the work happens in the job's chat.
      case 'contract':
        if (meta.chatId) {
          navigation.navigate('ChatDetail', {
            chatId: meta.chatId,
            otherUserId: item.senderId?._id || '',
            otherUserName: item.senderId?.name || 'Client',
            jobId: meta.jobId || undefined,
          });
        } else {
          goHome('Current');
        }
        break;
      default:
        goHome('Overview');
        break;
    }
  };

  const handleDelete = (id: string) => {
    deleteNotif.mutate(id, {
      onError: (err: any) =>
        Alert.alert('Error', apiErrorMessage(err, 'Could not delete the notification. Please try again.')),
    });
  };



  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScreenHeader
        title="Notifications"
        onBack={handleBack}
        applyTopInset={false}
        right={
          <View style={styles.headerRight}>
            {unreadCount > 0 && (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadBadgeText}>{unreadCount}</Text>
              </View>
            )}
            <TouchableOpacity
              onPress={handleMarkAllAsRead}
              disabled={unreadCount === 0 || markAllAsRead.isPending}
              accessibilityRole="button"
              style={styles.markAllBtn}>
              <Text
                numberOfLines={1}
                style={[
                  styles.markAllText,
                  unreadCount === 0 && {color: Colors.textMuted},
                ]}>
                {markAllAsRead.isPending ? '...' : 'Mark All Read'}
              </Text>
            </TouchableOpacity>
          </View>
        }
      />

      {/* Main List */}
      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.accent} />
          <Text style={styles.loadingText}>Loading notifications...</Text>
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={item => item._id}
          renderItem={({item, index}) => (
            <NotifRow
              item={item}
              index={index}
              onPress={handleNotificationPress}
              onDelete={handleDelete}
              deleteDisabled={deleteNotif.isPending}
            />
          )}
          contentContainerStyle={[
            styles.listContent,
            isWide && styles.wideContent,
            notifications.length === 0 && {flexGrow: 1},
          ]}
          showsVerticalScrollIndicator={false}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          ListEmptyComponent={
            isError ? (
              <View style={styles.emptyContainer}>
                <View style={styles.bellIconBox}>
                  <Icon name="wifi-off" size={40} color={Colors.textMuted} />
                </View>
                <Text style={styles.emptyTitle}>Couldn't load notifications</Text>
                <Text style={styles.emptySub}>Pull down or tap below to try again.</Text>
                <TouchableOpacity onPress={() => refetch()} style={styles.markAllBtn}>
                  <Text style={styles.markAllText}>Try Again</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <Animated.View style={[styles.emptyContainer, {opacity: headerFade}]}>
                <View style={styles.bellIconBox}>
                  <Icon name="bell-off" size={40} color={Colors.textMuted} />
                </View>
                <Text style={styles.emptyTitle}>All caught up!</Text>
                <Text style={styles.emptySub}>You have no notifications right now.</Text>
              </Animated.View>
            )
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.primaryLight},

  /* ── Header ── */
  headerRight: {flexDirection: 'row', alignItems: 'center', gap: 4},
  unreadBadge: {
    backgroundColor: Colors.accent,
    borderRadius: BorderRadius.full,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  unreadBadgeText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: 10,
    fontWeight: Typography.bold,
  },
  markAllBtn: {minHeight: 44, paddingHorizontal: 8, justifyContent: 'center', alignItems: 'center'},
  markAllText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
    color: Colors.accent,
  },

  /* ── Loading ── */
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  loadingText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textMuted,
    marginTop: Spacing.sm,
  },

  listContent: {padding: Spacing.md, gap: Spacing.sm},
  wideContent: {width: '100%', maxWidth: 720, alignSelf: 'center'},

  /* ── Notification Card ── */
  itemCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.gray200,
    overflow: 'hidden',
    ...Shadows.sm,
  },
  itemCardUnread: {
    backgroundColor: '#fafbff',
    borderColor: '#dde5f8',
  },
  unreadAccent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: Colors.accent,
    borderTopLeftRadius: BorderRadius.xl,
    borderBottomLeftRadius: BorderRadius.xl,
  },

  leftCol: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 10,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.accent,
    marginRight: 7,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: BorderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },

  contentCol: {flex: 1, marginRight: Spacing.sm},
  title: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.textMuted,
  },
  titleUnread: {
    color: Colors.text,
    fontFamily: Fonts.family,
    fontWeight: Typography.bold,
  },
  body: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  time: {
    fontFamily: Fonts.family,
    fontSize: 9,
    color: Colors.textMuted,
    marginTop: 4,
    fontWeight: Typography.medium,
  },

  deleteBtn: {
    width: 44,
    height: 44,
    marginRight: -Spacing.sm,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
  },

  /* ── Empty State ── */
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  bellIconBox: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.white,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.md,
    ...Shadows.sm,
  },
  emptyTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginBottom: 4,
  },
  emptySub: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});

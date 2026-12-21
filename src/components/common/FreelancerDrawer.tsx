/**
 * FreelancerDrawer — Left-side slide-in drawer menu
 * Opens from the hamburger icon on FreelancerOverviewScreen header.
 * Contains all primary navigation sections including Payment Center.
 */
import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  TouchableWithoutFeedback,
  ScrollView,
  useWindowDimensions,
  Alert,
  BackHandler,
} from 'react-native';
import BidIcon from './BidIcon';
import Icon from 'react-native-vector-icons/Feather';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { useAuthStore } from '../../store/authStore';
import { useFreelancerPlans } from '../../hooks/usePayment';
import AccountSwitchCard from '../account/AccountSwitchCard';
import { useAgencyMode } from '../../hooks/useAccount';

/** 82% of the window, capped so it stays a side panel on tablets. */
const drawerWidthFor = (windowWidth: number) => Math.min(windowWidth * 0.82, 320);

interface FreelancerDrawerProps {
  visible: boolean;
  onClose: () => void;
}

const MENU_SECTIONS = [
  {
    title: 'Main',
    items: [
      { id: 'overview', label: 'Dashboard', icon: 'grid', homeTab: 'Overview' },
      { id: 'find_jobs', label: 'Find Jobs', icon: 'search', screen: 'FreelancerSearch' },
      { id: 'profile', label: 'My Profile', icon: 'user', screen: 'FreelancerProfile' },
      { id: 'notifications', label: 'Notifications', icon: 'bell', screen: 'Notifications' },
    ],
  },
  {
    // Mirrors the website's freelancer sidebar sections.
    title: 'Work',
    items: [
      { id: 'current', label: 'Current Jobs', icon: 'briefcase', homeTab: 'Current' },
      { id: 'completed', label: 'Completed Jobs', icon: 'check-circle', homeTab: 'Completed' },
      { id: 'bid_insights', label: 'Bid Insights', icon: 'bar-chart-2', homeTab: 'Bids' },
      { id: 'invitations', label: 'Invitations', icon: 'mail', screen: 'FreelancerInvitations' },
      { id: 'messages', label: 'Messages', icon: 'message-square', homeTab: 'Messages' },
    ],
  },
  {
    title: 'Skillz',
    items: [
      { id: 'skillz_browse', label: 'Browse Skillz', icon: 'zap', screen: 'Skillz' },
      { id: 'skillz_mine', label: 'My Skillz', icon: 'layers', screen: 'MySkillz' },
      { id: 'skillz_post', label: 'Post a Skillz', icon: 'plus-circle', screen: 'SkillzForm', accent: true },
    ],
  },
  {
    title: 'Plans & Billing',
    items: [
      { id: 'plans', label: 'Upgrade Plan', icon: 'star', screen: 'FreelancerPlans', accent: true },
      { id: 'bids_count', label: 'Manage Bids', icon: 'layers', screen: 'FreelancerMembership' },
    ],
  },
  {
    title: 'Payment Center',
    items: [
      { id: 'payment_overview', label: 'Overview', icon: 'trending-up', screen: 'PaymentCenter', tab: 'overview' },
      { id: 'payment_tx', label: 'Transactions', icon: 'list', screen: 'PaymentCenter', tab: 'transactions' },
      { id: 'payment_wallet', label: 'Wallet', icon: 'credit-card', screen: 'PaymentCenter', tab: 'wallet' },
    ],
  },
  {
    title: 'Account',
    items: [
      { id: 'settings', label: 'Settings', icon: 'settings', screen: 'FreelancerSettings' },
    ],
  },
];

export default function FreelancerDrawer({ visible, onClose }: FreelancerDrawerProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const drawerWidth = drawerWidthFor(width);
  const navigation = useNavigation<any>();
  const { user, clearAuth } = useAuthStore();
  const { data: planData } = useFreelancerPlans();

  // Sign out press scale animation
  const signOutScaleAnim = useRef(new Animated.Value(1)).current;

  const [showSelf, setShowSelf] = React.useState(visible);

  const slideAnim = useRef(new Animated.Value(-drawerWidth)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;

  // Agency mode: the agency's plan and bids (the server answers for the agency).
  const agency = useAgencyMode();
  const subscription = planData?.subscription;
  const isOnPlus =
    (subscription?.planKey === 'plus' || subscription?.planKey === 'agency_plus') &&
    subscription?.isPlanActive &&
    !!subscription?.planExpiry &&
    new Date(subscription.planExpiry) > new Date();

  useEffect(() => {
    if (visible) {
      setShowSelf(true);
      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          useNativeDriver: true,
          damping: 20,
          stiffness: 150,
        }),
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -drawerWidth,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setShowSelf(false);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, slideAnim, backdropAnim]);

  // Android back closes the open menu instead of leaving the screen.
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  const getInitials = (name: string) => {
    const parts = name?.trim().split(/\s+/) || [];
    return parts.length >= 2
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : (name || 'U').substring(0, 2).toUpperCase();
  };

  const handleNavItem = (item: any) => {
    onClose();
    // Bottom-tab destinations live inside the FreelancerHome navigator.
    if (item.homeTab) {
      navigation.navigate('FreelancerHome', { screen: item.homeTab });
      return;
    }
    if (item.screen) {
      navigation.navigate(item.screen, item.tab ? { initialTab: item.tab } : undefined);
    }
  };

  const handleSignOutPressIn = () => {
    Animated.spring(signOutScaleAnim, {
      toValue: 0.96,
      tension: 100,
      friction: 5,
      useNativeDriver: true,
    }).start();
  };

  const handleSignOutPressOut = () => {
    Animated.spring(signOutScaleAnim, {
      toValue: 1,
      tension: 60,
      friction: 7,
      useNativeDriver: true,
    }).start();
  };

  const handleSignOut = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: () => {
            onClose();
            clearAuth();
          },
        },
      ],
      { cancelable: true },
    );
  };

  if (!showSelf) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Backdrop */}
      <TouchableWithoutFeedback onPress={onClose}>
        <Animated.View
          style={[styles.backdrop, { opacity: backdropAnim }]}
        />
      </TouchableWithoutFeedback>

      {/* Drawer panel */}
      <Animated.View style={[styles.drawer, { width: drawerWidth, transform: [{ translateX: slideAnim }] }]}>
        <ScrollView style={styles.scrollArea} showsVerticalScrollIndicator={false} bounces={false}>
          {/* User header */}
          <View style={[styles.userHeader, { paddingTop: insets.top + Spacing.lg }]}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>{getInitials(user?.name || 'User')}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.userName} numberOfLines={1}>{user?.name || 'Freelancer'}</Text>
              <Text style={styles.userEmail} numberOfLines={1}>{user?.email || ''}</Text>
            </View>
          </View>

          {/* Account switch: Freelancer, Client, client accounts, agencies */}
          <AccountSwitchCard />

          {/* Plan badge */}
          <View style={styles.planBadgeRow}>
            <View style={[styles.planBadge, isOnPlus ? styles.planBadgePlus : styles.planBadgeFree]}>
              <Icon name={isOnPlus ? 'star' : 'zap'} size={12} color={isOnPlus ? Colors.white : '#1B365D'} />
              <Text style={[styles.planBadgeText, { color: isOnPlus ? Colors.white : '#1B365D' }]}>
                {agency ? (isOnPlus ? 'Agency Plus' : 'Agency Basic') : isOnPlus ? 'Plus Plan Active' : 'Basic Plan'}
              </Text>
            </View>
            {subscription && (
              <Text style={styles.bidsRemaining}>
                <BidIcon size={13} /> {subscription.bidsRemaining} bids left
              </Text>
            )}
          </View>

          <View style={styles.divider} />

          {/* Menu sections */}
          {/* Agency mode: agency plans and bids are bought on the website. */}
          {(agency
            ? MENU_SECTIONS.filter(s => s.title !== 'Plans & Billing').map(s =>
                s.title === 'Main'
                  ? { ...s, items: s.items.map(i => (i.id === 'overview' ? { ...i, label: 'Agency Dashboard' } : i)) }
                  : s,
              )
            : MENU_SECTIONS
          ).map((section, si) => (
            <View key={si} style={styles.section}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              {section.items.map(item => (
                <TouchableOpacity
                  key={item.id}
                  style={styles.menuItem}
                  onPress={() => handleNavItem(item)}
                  activeOpacity={0.7}>
                  <View style={[
                    styles.menuItemIcon,
                    (item as any).accent && styles.menuItemIconAccent,
                  ]}>
                    <Icon
                      name={item.icon}
                      size={16}
                      color={(item as any).accent ? Colors.white : '#1B365D'}
                    />
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                    styles.menuItemLabel,
                    (item as any).accent && styles.menuItemLabelAccent,
                  ]}>
                    {item.label}
                  </Text>
                  {item.id === 'plans' && (
                    <View style={styles.upgradeBadge}>
                      <Text style={styles.upgradeBadgeText}>Upgrade</Text>
                    </View>
                  )}
                </TouchableOpacity>
              ))}
            </View>
          ))}

          <View style={{ height: 16 }} />
        </ScrollView>

        {/* ── Sign Out Footer — always visible at bottom ── */}
        <View style={[styles.signOutFooter, { paddingBottom: Math.max(insets.bottom, 8) + 16 }]}>
          <View style={styles.signOutDivider} />
          <TouchableOpacity
            onPressIn={handleSignOutPressIn}
            onPressOut={handleSignOutPressOut}
            onPress={handleSignOut}
            accessibilityRole="button"
            activeOpacity={1}>
            <Animated.View
              style={[
                styles.signOutBtn,
                { transform: [{ scale: signOutScaleAnim }] },
              ]}>
              <View style={styles.signOutIconWrap}>
                <Icon name="log-out" size={16} color="#ef4444" />
              </View>
              <Text style={styles.signOutLabel}>Sign Out</Text>
              <Icon name="chevron-right" size={14} color="#ef4444" />
            </Animated.View>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  drawer: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: Colors.white,
    ...Shadows.lg,
    elevation: 20,
    flexDirection: 'column',
  },
  scrollArea: {
    flex: 1,
  },

  // User header
  userHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: Spacing.lg,
    paddingTop: 56,
    paddingBottom: Spacing.md,
    backgroundColor: '#1B365D',
  },
  avatarCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  avatarText: { color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.bold, fontSize: Typography.lg },
  userName: { color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.bold, fontSize: Typography.base },
  userEmail: { color: 'rgba(255,255,255,0.65)', fontFamily: Fonts.family, fontSize: Typography.xs, marginTop: 2 },

  // Plan badge
  planBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    backgroundColor: '#f0f4ff',
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
  },
  planBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  planBadgePlus: { backgroundColor: Colors.accent },
  planBadgeFree: { backgroundColor: '#e0e7ff' },
  planBadgeText: { fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.semibold },
  bidsRemaining: { fontFamily: Fonts.family, fontSize: Typography.xs, color: '#1B365D', fontWeight: Typography.medium },

  divider: { height: 1, backgroundColor: Colors.gray200 },

  // Sections
  section: { paddingTop: Spacing.md, paddingBottom: 4 },
  sectionTitle: {
    fontFamily: Fonts.family,
    fontSize: 10,
    fontWeight: Typography.bold,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
    paddingHorizontal: Spacing.lg,
    marginBottom: 6,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 12,
    minHeight: 48,
  },
  menuItemIcon: {
    width: 34,
    height: 34,
    borderRadius: BorderRadius.md,
    backgroundColor: '#eff6ff',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  menuItemIconAccent: { backgroundColor: Colors.accent },
  menuItemLabel: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.medium,
    color: Colors.text,
  },
  menuItemLabelAccent: { color: Colors.accent, fontFamily: Fonts.family, fontWeight: Typography.semibold },
  upgradeBadge: {
    backgroundColor: '#fff7ed',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: '#fed7aa',
  },
  upgradeBadgeText: { fontFamily: Fonts.family, fontSize: 10, color: Colors.accent, fontWeight: Typography.bold },

  // Sign Out
  signOutFooter: {
    backgroundColor: Colors.white,
    paddingBottom: 24,
  },
  signOutDivider: {
    height: 1,
    backgroundColor: '#fde8e8',
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 13,
    borderRadius: BorderRadius.lg,
    backgroundColor: '#fff5f5',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  signOutIconWrap: {
    width: 34,
    height: 34,
    borderRadius: BorderRadius.md,
    backgroundColor: '#fee2e2',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  signOutLabel: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: '#ef4444',
  },
});

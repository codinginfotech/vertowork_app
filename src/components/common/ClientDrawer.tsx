/**
 * ClientDrawer — Left-side slide-in drawer menu for Clients
 * Contains all client-side navigation paths: Overview, Find Talent, Wallet, Settings.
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
import { useGetClientMembershipStatus } from '../../hooks/useProfile';
import AccountSwitchCard from '../account/AccountSwitchCard';

// 82% of the window, capped at 320dp (read live so rotation / split-screen is right).
const MAX_DRAWER_WIDTH = 320;

interface ClientDrawerProps {
  visible: boolean;
  onClose: () => void;
}

const MENU_SECTIONS = [
  {
    title: 'Main',
    items: [
      { id: 'overview', label: 'Dashboard', icon: 'grid', screen: 'Overview' },
      { id: 'find_talent', label: 'Find Talent', icon: 'users', screen: 'ClientFindTalent' },
      { id: 'saved', label: 'Saved Freelancers', icon: 'bookmark', screen: 'Saved' },
      { id: 'messages', label: 'Messages', icon: 'message-square', screen: 'Messages' },
      { id: 'notifications', label: 'Notifications', icon: 'bell', screen: 'Notifications' },
    ],
  },
  {
    title: 'Jobs',
    items: [
      { id: 'current_jobs', label: 'Current Jobs', icon: 'briefcase', screen: 'Current' },
      { id: 'completed_jobs', label: 'Completed Jobs', icon: 'check-circle', screen: 'Completed' },
      { id: 'drafts', label: 'Draft Jobs', icon: 'file-text', screen: 'Drafts' },
      { id: 'post_job', label: 'Post a Job', icon: 'plus-circle', screen: 'PostJob', accent: true },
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
    title: 'Billing & Wallet',
    items: [
      { id: 'wallet', label: 'My Wallet', icon: 'credit-card', screen: 'ClientWallet' },
    ],
  },
  {
    title: 'Account',
    items: [
      { id: 'settings', label: 'Settings', icon: 'settings', screen: 'ClientSettings' },
    ],
  },
];

export default function ClientDrawer({ visible, onClose }: ClientDrawerProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const drawerWidth = Math.min(width * 0.82, MAX_DRAWER_WIDTH);
  const navigation = useNavigation<any>();
  const { user, clearAuth } = useAuthStore();
  const { data: statusData } = useGetClientMembershipStatus();

  // Sign out press scale animation
  const signOutScaleAnim = useRef(new Animated.Value(1)).current;

  const [showSelf, setShowSelf] = React.useState(visible);

  const slideAnim = useRef(new Animated.Value(-MAX_DRAWER_WIDTH)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;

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
  }, [visible, slideAnim, backdropAnim, drawerWidth]);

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
    if (item.screen) {
      // Bottom tabs are accessed via ClientHome navigator or directly on main stack
      if (['Overview', 'Current', 'Completed', 'Drafts', 'Saved', 'Messages'].includes(item.screen)) {
        navigation.navigate('ClientHome', { screen: item.screen });
      } else {
        navigation.navigate(item.screen);
      }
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

  const planLabel = statusData?.subscription?.planLabel || 'Free';
  const bitsRemaining = statusData?.subscription?.bitsRemaining ?? 0;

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
          <View style={[styles.userHeader, { paddingTop: insets.top + 24 }]}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>{getInitials(user?.name || 'User')}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.userName} numberOfLines={1}>{user?.name || 'Client'}</Text>
              <Text style={styles.userEmail} numberOfLines={1}>{user?.email || ''}</Text>
            </View>
          </View>

          {/* Account switch: Freelancer, Client, client accounts, agencies */}
          <AccountSwitchCard />

          {/* Plan badge */}
          <View style={styles.planBadgeRow}>
            <View style={styles.planBadge}>
              <Icon name="award" size={12} color="#1B365D" />
              <Text style={styles.planBadgeText}>
                {planLabel} Plan
              </Text>
            </View>
            <Text style={styles.bidsRemaining}>
              <BidIcon size={13} /> {bitsRemaining} Bits left
            </Text>
          </View>

          <View style={styles.divider} />

          {/* Menu sections */}
          {MENU_SECTIONS.map((section, si) => (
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
                    item.accent && styles.menuItemIconAccent,
                  ]}>
                    <Icon
                      name={item.icon}
                      size={16}
                      color={item.accent ? Colors.white : '#1B365D'}
                    />
                  </View>
                  <Text numberOfLines={2} style={[
                    styles.menuItemLabel,
                    item.accent && styles.menuItemLabelAccent,
                  ]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ))}

          <View style={{ height: 16 }} />
        </ScrollView>

        {/* ── Sign Out Footer — always visible at bottom ── */}
        <View style={[styles.signOutFooter, { paddingBottom: Math.max(24, insets.bottom + 12) }]}>
          <View style={styles.signOutDivider} />
          <TouchableOpacity
            onPressIn={handleSignOutPressIn}
            onPressOut={handleSignOutPressOut}
            onPress={handleSignOut}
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
    backgroundColor: '#e0e7ff',
  },
  planBadgeText: { fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.semibold, color: '#1B365D' },
  bidsRemaining: { fontFamily: Fonts.family, fontSize: Typography.xs, color: '#1B365D', fontWeight: Typography.medium },
  divider: { height: 1, backgroundColor: Colors.gray200 },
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

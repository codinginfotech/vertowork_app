/**
 * Header for client screens (logo, notifications, Find Talent).
 *
 * The left slot uses exactly the same geometry as ScreenHeader (48x48 button,
 * same row height, padding, icon and size), so the back arrow / menu button sit
 * in the same place on every screen of the app.
 *
 * Left slot:
 *  - showBack → back arrow (`onBack` overrides; otherwise goBack, or the client
 *    Overview tab when there is nothing to go back to).
 *  - otherwise showMenu → menu button.
 * When both showBack and showMenu (with onMenuPress) are set — the secondary
 * tab screens — the menu button moves to the right slot.
 */
import React from 'react';
import {View, Text, StyleSheet, TouchableOpacity, useWindowDimensions} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import {useNavigation} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Fonts, Colors, Typography, Shadows} from '../../theme';
import {useNotificationsUnreadCount} from '../../hooks/useNotifications';
import {useAuthStore} from '../../store/authStore';
import BrandLogo from './BrandLogo';
import {HEADER_HEIGHT} from './ScreenHeader';

const SIDE = 48; // same slot as ScreenHeader

interface ClientHeaderProps {
  title?: string;
  showBack?: boolean;
  showMenu?: boolean;
  showNotification?: boolean;
  showFindTalent?: boolean;
  onMenuPress?: () => void;
  /** Replaces the default back behaviour. */
  onBack?: () => void;
  rightExtra?: React.ReactNode;
}

export default function ClientHeader({
  title,
  showBack = false,
  showMenu = true,
  showNotification = true,
  showFindTalent = false,
  onMenuPress,
  onBack,
  rightExtra,
}: ClientHeaderProps) {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const {width} = useWindowDimensions();
  const {user} = useAuthStore();
  const {data: unreadCount = 0} = useNotificationsUnreadCount(user?.id);

  // Narrow phones: Find Talent becomes an icon button, logo drops its wordmark.
  const compact = width < 380;
  const menuOnRight = showBack && showMenu && !!onMenuPress;

  const goBack = () => {
    if (onBack) return onBack();
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('ClientHome', {screen: 'Overview'});
  };

  const menuButton = (
    <TouchableOpacity
      style={styles.iconBtn}
      onPress={onMenuPress}
      testID="open-menu"
      accessibilityRole="button"
      accessibilityLabel="Open menu">
      <Icon name="menu" size={22} color={Colors.accentNavy} />
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, {paddingTop: insets.top}]}>
      <View style={styles.row}>
        {/* Left: back or menu (same slot as ScreenHeader) */}
        <View style={styles.side}>
          {showBack ? (
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={goBack}
              hitSlop={{top: 4, bottom: 4, left: 4, right: 4}}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              testID="header-back">
              <Icon name="arrow-left" size={22} color={Colors.accentNavy} />
            </TouchableOpacity>
          ) : showMenu ? (
            menuButton
          ) : null}
        </View>

        {/* Center: title or logo */}
        <View style={styles.center}>
          {title ? (
            <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
              {title}
            </Text>
          ) : (
            <BrandLogo size={30} textSize={18} showText={width >= 340} />
          )}
        </View>

        {/* Right: extras, find talent, notifications, menu (tab screens) */}
        <View style={[styles.side, styles.sideRight]}>
          {rightExtra}
          {showFindTalent &&
            (compact ? (
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={() => navigation.navigate('ClientFindTalent')}
                accessibilityRole="button"
                accessibilityLabel="Find Talent">
                <Icon name="search" size={20} color={Colors.accent} />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.findTalentBtn}
                onPress={() => navigation.navigate('ClientFindTalent')}
                hitSlop={{top: 6, bottom: 6, left: 4, right: 4}}
                accessibilityRole="button"
                accessibilityLabel="Find Talent">
                <Icon name="search" size={13} color={Colors.accent} />
                <Text style={styles.findTalentText} numberOfLines={1}>Find Talent</Text>
              </TouchableOpacity>
            ))}
          {showNotification && (
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => navigation.navigate('Notifications')}
              accessibilityRole="button"
              accessibilityLabel="Notifications">
              <Icon name="bell" size={20} color={Colors.accentNavy} />
              {unreadCount > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          )}
          {menuOnRight && menuButton}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.white,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.gray200,
    ...Shadows.sm,
  },
  row: {
    height: HEADER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  side: {
    minWidth: SIDE,
    flexDirection: 'row',
    alignItems: 'center',
  },
  sideRight: {
    justifyContent: 'flex-end',
  },
  center: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  iconBtn: {
    width: SIDE,
    height: SIDE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: SIDE / 2,
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: Colors.accent,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: 9,
    fontWeight: '700',
  },
  title: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  findTalentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
    backgroundColor: Colors.accentGlow,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.accent,
    marginRight: 4,
  },
  findTalentText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: '600',
    color: Colors.accent,
  },
});

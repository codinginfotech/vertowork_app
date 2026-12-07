import React from 'react';
import {View, Text, StyleSheet, TouchableOpacity} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import {useNavigation} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Fonts, Colors, Typography, Spacing, Shadows} from '../../theme';
import {useNotificationsUnreadCount} from '../../hooks/useNotifications';
import {useAuthStore} from '../../store/authStore';
import BrandLogo from './BrandLogo';

interface ClientHeaderProps {
  title?: string;
  showBack?: boolean;
  showMenu?: boolean;
  showNotification?: boolean;
  showFindTalent?: boolean;
  onMenuPress?: () => void;
  rightExtra?: React.ReactNode;
}

export default function ClientHeader({
  title,
  showBack = false,
  showMenu = true,
  showNotification = true,
  showFindTalent = false,
  onMenuPress,
  rightExtra,
}: ClientHeaderProps) {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const {user} = useAuthStore();
  const {data: unreadCount = 0} = useNotificationsUnreadCount(user?.id);

  return (
    <View style={[styles.container, {paddingTop: insets.top + 4}]}>
      <View style={styles.inner}>
        {/* Left: back or menu */}
        <View style={styles.left}>
          {showBack ? (
            <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.goBack()}>
              <Icon name="arrow-left" size={20} color={Colors.accentNavy} />
            </TouchableOpacity>
          ) : showMenu ? (
            <TouchableOpacity style={styles.iconBtn} onPress={onMenuPress} testID="open-menu" accessibilityLabel="Open menu">
              <Icon name="menu" size={22} color={Colors.accentNavy} />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Center: title */}
        {title ? (
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
        ) : (
          <BrandLogo size={30} textSize={18} />
        )}

        {/* Right: find talent + notifications */}
        <View style={styles.right}>
          {rightExtra}
          {showFindTalent && (
            <TouchableOpacity
              style={styles.findTalentBtn}
              onPress={() => navigation.navigate('ClientFindTalent')}>
              <Icon name="search" size={13} color={Colors.accent} />
              <Text style={styles.findTalentText}>Find Talent</Text>
            </TouchableOpacity>
          )}
          {showNotification && (
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => navigation.navigate('Notifications')}>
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
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
    ...Shadows.sm,
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingBottom: 12,
    justifyContent: 'space-between',
    minHeight: 48,
  },
  left: {
    width: 40,
    alignItems: 'flex-start',
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconBtn: {
    padding: 8,
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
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
    flex: 1,
    textAlign: 'center',
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: '700',
    color: Colors.accentNavy,
    marginHorizontal: 8,
  },
  logoRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.accent,
    marginRight: 6,
  },
  logoText: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: '800',
    color: Colors.accentNavy,
  },
  logoPro: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: '800',
    color: Colors.accent,
  },
  findTalentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.accentGlow,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.accent,
  },
  findTalentText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: '600',
    color: Colors.accent,
  },
});

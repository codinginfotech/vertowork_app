/**
 * "Switch account" row for the side menus: shows the account in use and opens
 * the account menu (website: the header's profile menu).
 */
import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { Colors, Fonts, Spacing, Typography } from '../../theme';
import { useMyAgencyInvites } from '../../hooks/useAccount';
import AccountSwitcherSheet, { useCurrentAccountLabel } from './AccountSwitcherSheet';

export default function AccountSwitchCard({ onOpen }: { onOpen?: () => void }) {
  const [open, setOpen] = useState(false);
  const label = useCurrentAccountLabel();
  const { data: invites = [] } = useMyAgencyInvites();
  return (
    <>
      <TouchableOpacity
        style={styles.card}
        testID="switch-account"
        accessibilityLabel="Switch account"
        activeOpacity={0.75}
        onPress={() => {
          onOpen?.();
          setOpen(true);
        }}>
        <Icon name="repeat" size={16} color={Colors.accentNavy} />
        <View style={{ flex: 1 }}>
          <Text style={styles.caption}>Current account</Text>
          <Text style={styles.label} numberOfLines={1}>{label}</Text>
        </View>
        {invites.length > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{invites.length}</Text>
          </View>
        )}
        <Text style={styles.switchText}>Switch</Text>
        <Icon name="chevron-right" size={16} color={Colors.accent} />
      </TouchableOpacity>
      <AccountSwitcherSheet visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.gray200,
    backgroundColor: Colors.primaryLight,
  },
  caption: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.gray500 },
  label: { fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.text },
  switchText: { fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.accent },
  badge: { minWidth: 18, height: 18, borderRadius: 9, backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeText: { color: Colors.white, fontFamily: Fonts.family, fontSize: 10, fontWeight: Typography.bold },
});

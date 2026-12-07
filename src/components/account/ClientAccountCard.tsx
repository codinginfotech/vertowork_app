/**
 * The client account in use (website: the business dashboard's sidebar card):
 * name, "Client Account", owner, total jobs and Post Job.
 */
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { useNavigation } from '@react-navigation/native';
import { Colors, Fonts, Spacing, Typography } from '../../theme';
import { useAuthStore } from '../../store/authStore';
import { useCurrentJobsClients } from '../../hooks/useProfile';

const initials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return (parts.length === 1 ? parts[0][0] : parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

export default function ClientAccountCard() {
  const navigation = useNavigation<any>();
  const user = useAuthStore(s => s.user);
  const page = useAuthStore(s => (s.user?.role === 'client' ? s.businessPage : null));
  const { data } = useCurrentJobsClients(page?._id);
  if (!page) return null;
  return (
    <View style={styles.card}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{initials(page.name || 'B')}</Text>
        <View style={styles.badge}>
          <Icon name="briefcase" size={10} color={Colors.white} />
        </View>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.name} numberOfLines={1}>{page.name}</Text>
        <Text style={styles.sub}>Client Account</Text>
        <Text style={styles.owner} numberOfLines={1}>Owner: {user?.name || 'You'}</Text>
      </View>
      <View style={styles.stat}>
        <Text style={styles.statValue}>{data?.stats?.totalSidebar ?? 0}</Text>
        <Text style={styles.statLabel} numberOfLines={1}>Total Jobs</Text>
      </View>
      <TouchableOpacity
        style={styles.post}
        onPress={() => navigation.navigate('PostJob')}
        accessibilityRole="button"
        accessibilityLabel="Post Job">
        <Icon name="plus" size={16} color={Colors.white} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.gray200,
    backgroundColor: Colors.white,
    marginBottom: Spacing.base,
  },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: Colors.accentNavy, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.bold, fontSize: Typography.md },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.accent,
    borderWidth: 2,
    borderColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.bold, color: Colors.text },
  sub: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.gray500 },
  owner: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.gray400, marginTop: 1 },
  stat: { alignItems: 'center', paddingHorizontal: 4 },
  statValue: { fontFamily: Fonts.family, fontSize: Typography.lg, fontWeight: Typography.bold, color: Colors.text },
  statLabel: { fontFamily: Fonts.family, fontSize: 10, color: Colors.gray500 },
  post: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center' },
});

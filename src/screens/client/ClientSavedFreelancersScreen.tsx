import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Alert } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { useGetSavedFreelancers, useSaveFreelancer } from '../../hooks/useProfile';
import { SkeletonJobList } from '../../components/common/SkeletonLoader';
import ClientHeader from '../../components/common/ClientHeader';
import ClientDrawer from '../../components/common/ClientDrawer';
import HireForJobModal from '../../components/common/HireForJobModal';
import { useNavigation } from '@react-navigation/native';
import { centeredContent } from './responsiveLayout';
import { apiErrorMessage } from '../../utils/errors';

const getInitials = (name: string = '') => {
  const p = name.trim().split(/\s+/);
  return p.length >= 2 ? (p[0][0] + p[p.length - 1][0]).toUpperCase() : name.substring(0, 2).toUpperCase();
};
const AVATAR_COLORS = ['#FF6B35', '#1B365D', '#a855f7', '#22c55e', '#3b82f6', '#ec4899'];

export default function ClientSavedFreelancersScreen() {
  const navigation = useNavigation<any>();
  const [refreshing, setRefreshing] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);

  // Hire modal states
  const [hireFreelancer, setHireFreelancer] = useState<{ id: string; name: string } | null>(null);

  const { data, isLoading, isError, refetch } = useGetSavedFreelancers();
  // The server has no DELETE route: POST /api/client/saved-freelancers toggles.
  const toggleMut = useSaveFreelancer();

  // GET /api/client/saved-freelancers answers { freelancers: [...] }.
  const savedList = data?.freelancers || data?.savedFreelancers || [];

  const goOverview = () => navigation.navigate('ClientHome', { screen: 'Overview' });

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const handleUnsave = (freelancerId: string, name: string) => {
    Alert.alert('Remove Bookmark', `Remove ${name} from saved freelancers?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          if (toggleMut.isPending) return;
          toggleMut.mutate(freelancerId, {
            onSuccess: () => refetch(),
            onError: (err: any) =>
              Alert.alert('Error', apiErrorMessage(err, 'Failed to remove bookmark. Please try again.')),
          });
        },
      },
    ]);
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ClientHeader showBack onBack={goOverview} showMenu={true} onMenuPress={() => setDrawerVisible(true)} />
        <ScrollView style={styles.container} contentContainerStyle={centeredContent} showsVerticalScrollIndicator={false}>
          <SkeletonJobList count={3} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Header */}
      <ClientHeader showBack onBack={goOverview} showMenu={true} onMenuPress={() => setDrawerVisible(true)} />

      <ScrollView
        contentContainerStyle={[styles.content, centeredContent]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accent} />}>
        <Text style={styles.pageTitle}>Saved Freelancers</Text>
        <Text style={styles.pageSub}>{savedList.length} saved profile{savedList.length !== 1 ? 's' : ''}</Text>

        {isError && savedList.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>Couldn't load saved freelancers</Text>
            <Text style={styles.emptySub}>Check your connection and pull down to try again.</Text>
          </View>
        ) : savedList.length === 0 ? (
          <View style={styles.emptyState}>
            <Icon name="bookmark" size={44} color={Colors.gray400} style={styles.emptyIcon} />
            <Text style={styles.emptyTitle}>No saved freelancers</Text>
            <Text style={styles.emptySub}>Browse freelancer profiles and save the ones you'd like to work with.</Text>
          </View>
        ) : (
          <View style={styles.grid}>
          {savedList.map((item: any, index: number) => {
            const profile = item.freelancerProfile || item;
            const name = profile.name || 'Anonymous';
            const freelancerId = profile.userId || profile._id || item.freelancerId;
            const bgColor = AVATAR_COLORS[index % AVATAR_COLORS.length];
            return (
              <View key={item._id || index} style={styles.card}>
                <TouchableOpacity
                  style={styles.profileTap}
                  onPress={() => navigation.navigate('ClientFreelancerProfile', { userId: freelancerId })}>
                  <View style={styles.profileRow}>
                    <View style={[styles.avatar, { backgroundColor: bgColor }]}>
                      <Text style={styles.avatarText}>{getInitials(name)}</Text>
                    </View>
                    <View style={styles.profileInfo}>
                      <Text style={styles.profileName} numberOfLines={1}>{name}</Text>
                      <Text style={styles.profileLocation} numberOfLines={1}>{profile.location || 'Location not set'}</Text>
                    </View>
                    <TouchableOpacity style={styles.savedIcon} onPress={() => handleUnsave(freelancerId, name)} accessibilityRole="button" accessibilityLabel="Remove Bookmark">
                      <Icon name="bookmark" size={20} color={Colors.accent} />
                    </TouchableOpacity>
                  </View>

                  {profile.title && <Text style={styles.profileTitle}>{profile.title}</Text>}

                  <View style={styles.metaRow}>
                    {Number(profile.hourlyRate) > 0 && (
                      <View style={styles.metaChip}>
                        <Text style={styles.metaChipText}>${profile.hourlyRate}/hr</Text>
                      </View>
                    )}
                    {profile.completedJobs != null && (
                      <View style={styles.metaChip}>
                        <Text style={styles.metaChipText}>{profile.completedJobs} jobs done</Text>
                      </View>
                    )}
                  </View>

                  {profile.skills?.length > 0 && (
                    <View style={styles.skillsRow}>
                      {profile.skills.slice(0, 4).map((s: string) => (
                        <View key={s} style={styles.skillChip}>
                          <Text style={styles.skillChipText}>{s}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.inviteBtn}
                  onPress={() => setHireFreelancer({ id: freelancerId, name })}>
                  <Text style={styles.inviteBtnText}>Invite to Job</Text>
                </TouchableOpacity>
              </View>
            );
          })}
          </View>
        )}
        <View style={{ height: 24 }} />
      </ScrollView>

      {/* Drawer */}
      <ClientDrawer visible={drawerVisible} onClose={() => setDrawerVisible(false)} />

      {/* Hire Modal Popup */}
      {hireFreelancer && (
        <HireForJobModal
          visible={!!hireFreelancer}
          onClose={() => setHireFreelancer(null)}
          freelancerId={hireFreelancer.id}
          freelancerName={hireFreelancer.name}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.white },
  content: { padding: Spacing.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.md },
  pageTitle: { fontFamily: Fonts.family, fontSize: Typography['2xl'], fontWeight: Typography.bold, color: Colors.accentNavy },
  pageSub: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, marginBottom: Spacing.lg, marginTop: 4 },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyIcon: {marginBottom: Spacing.md},
  emptyTitle: { fontFamily: Fonts.family, fontSize: Typography.xl, fontWeight: Typography.bold, color: Colors.accentNavy, marginBottom: 8 },
  emptySub: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, textAlign: 'center', paddingHorizontal: 20 },
  card: { flexGrow: 1, flexBasis: 300, minWidth: 0, backgroundColor: Colors.white, borderRadius: BorderRadius.xl, padding: Spacing.lg, marginBottom: Spacing.md, borderWidth: 1, borderColor: Colors.gray200, ...Shadows.sm },
  profileTap: { flex: 1 },
  profileRow: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.sm },
  avatar: { width: 48, height: 48, borderRadius: BorderRadius.full, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.bold, fontSize: Typography.base },
  profileInfo: { flex: 1, minWidth: 0, marginLeft: Spacing.md },
  profileName: { fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.semibold, color: Colors.accentNavy },
  profileLocation: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary },
  savedIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  profileTitle: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, fontStyle: 'italic', marginBottom: Spacing.sm },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginBottom: Spacing.sm },
  metaChip: { backgroundColor: '#eff6ff', paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full },
  metaChipText: { fontFamily: Fonts.family, fontSize: Typography.xs, color: '#2563eb', fontWeight: Typography.medium },
  skillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: Spacing.md },
  skillChip: { backgroundColor: Colors.primaryLight, paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full },
  skillChipText: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary },
  inviteBtn: { minHeight: 44, justifyContent: 'center', borderWidth: 2, borderColor: Colors.accentNavy, borderRadius: BorderRadius.lg, paddingVertical: 12, alignItems: 'center' },
  inviteBtnText: { fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.accentNavy },
});

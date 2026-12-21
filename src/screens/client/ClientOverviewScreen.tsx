import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { useGetAllFreelancerProfiles, useGetClientDrafts, useCompletedJobs } from '../../hooks/useProfile';
import { useAuthStore } from '../../store/authStore';
import { SkeletonClientDashboard } from '../../components/common/SkeletonLoader';
import ClientHeader from '../../components/common/ClientHeader';
import ClientDrawer from '../../components/common/ClientDrawer';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Feather';
import HireForJobModal from '../../components/common/HireForJobModal';
import ClientAccountCard from '../../components/account/ClientAccountCard';
import { useActiveBusinessPageId } from '../../hooks/useAccount';
import { centeredContent, useResponsiveLayout } from './responsiveLayout';

const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
};

const GRADIENT_COLORS = ['#FF6B35', '#1B365D', '#a855f7', '#22c55e', '#3b82f6', '#ef4444', '#14b8a6', '#6366f1'];

export default function ClientOverviewScreen() {
  const { isWide } = useResponsiveLayout();
  const { user } = useAuthStore();
  const navigation = useNavigation<any>();
  const firstName = user?.name?.split(' ')[0] || 'User';

  const [refreshing, setRefreshing] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);

  // Rehire/Hire state
  const [hireFreelancer, setHireFreelancer] = useState<{ id: string; name: string } | null>(null);

  const { data: freelancerProfiles, isLoading: profilesLoading, refetch: refetchProfiles } = useGetAllFreelancerProfiles({ limit: 5 });
  // Scoped to the active client account, like the Drafts and Completed tabs.
  const businessId = useActiveBusinessPageId();
  const { data: drafts, isLoading: draftsLoading, isError: draftsError, refetch: refetchDrafts } = useGetClientDrafts(businessId);
  const { data: completedJobsData, refetch: refetchCompleted } = useCompletedJobs(1, 1, businessId);

  // Never recommend the client's own freelancer profile to them.
  const freelancerProfilesData = (freelancerProfiles?.profiles || [])
    .filter((p: any) => String(p.userId ?? p._id ?? '') !== String(user?.id ?? ''))
    .slice(0, 4);
  const draftsData = drafts?.drafts?.slice(0, 1) || [];
  const lastCompletedJob = completedJobsData?.jobs?.[0];
  const isLoading = profilesLoading || draftsLoading;

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refetchProfiles(), refetchDrafts(), refetchCompleted()]);
    setRefreshing(false);
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ClientHeader showMenu={true} onMenuPress={() => setDrawerVisible(true)} />
        <ScrollView style={styles.scroll} contentContainerStyle={centeredContent} showsVerticalScrollIndicator={false}>
          <SkeletonClientDashboard />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Client Header with Hamburger Toggle */}
      <ClientHeader showMenu={true} onMenuPress={() => setDrawerVisible(true)} showFindTalent={true} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, centeredContent]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accent} />}>

        {/* Working in an extra client account: which one */}
        <ClientAccountCard />

        {/* Header Title */}
        <View style={styles.header}>
          <Text style={styles.welcomeText}>Welcome back, {firstName}</Text>
          <Text style={styles.welcomeSub}>Your hiring hub, all in one place</Text>
        </View>

        {/* Overview / Draft Section */}
        <Text style={styles.sectionTitle}>Overview</Text>
        <View style={[styles.overviewGrid, isWide && styles.overviewGridWide]}>
          {draftsData.length > 0 ? (
            draftsData.map((draft: any) => (
              <View key={draft._id} style={[styles.overviewCard, isWide && styles.gridItem]}>
                <View style={styles.overviewCardIcon}>
                  <Icon name="file-text" size={20} color="#2563eb" />
                </View>
                <Text style={styles.overviewCardTag}>Draft Job Post</Text>
                <Text style={styles.overviewCardTitle}>{draft.title || draft.subCategory || 'Untitled Draft'}</Text>
                <Text style={styles.overviewCardSub}>Add scope to continue posting</Text>
                <TouchableOpacity
                  style={styles.outlineBtn}
                  onPress={() => navigation.navigate('PostJob', { draftData: draft })}>
                  <Text style={styles.outlineBtnText}>View Draft</Text>
                </TouchableOpacity>
              </View>
            ))
          ) : (
            <View style={[styles.overviewCard, styles.emptyCard, isWide && styles.gridItem]}>
              <Icon name="clipboard" size={36} color={Colors.gray400} style={styles.emptyIcon} />
              <Text style={styles.emptyTitle}>{draftsError ? "Couldn't load drafts" : 'No drafts yet'}</Text>
              <Text style={styles.emptySub}>
                {draftsError ? 'Pull down to try again.' : 'Save job posts as drafts to finish them later.'}
              </Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.overviewCard, styles.dashedCard, isWide && styles.gridItem]}
            onPress={() => navigation.navigate('PostJob')}>
            <View style={styles.addIconWrap}>
              <Text style={styles.addIcon}>+</Text>
            </View>
            <Text style={styles.addLabel}>Post a Job</Text>
          </TouchableOpacity>
        </View>

        {/* Work Together Again (Rehire Flow) */}
        <Text style={styles.sectionTitle}>Work together again</Text>
        {lastCompletedJob ? (
          <View style={styles.card}>
            <View style={styles.profileRow}>
              <View style={[styles.avatar, { backgroundColor: Colors.accentNavy }]}>
                <Text style={styles.avatarText}>{getInitials(lastCompletedJob.freelancerInfo?.name || 'A')}</Text>
              </View>
              <View style={styles.flex1}>
                <Text style={styles.profileName} numberOfLines={2}>{lastCompletedJob.freelancerInfo?.name}</Text>
                <Text style={styles.profileSub} numberOfLines={1}>{lastCompletedJob.freelancerInfo?.location || 'Location not set'}</Text>
              </View>
            </View>
            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{lastCompletedJob.freelancerInfo?.completedJobs || 0}</Text>
                <Text style={styles.statLabel}>Jobs</Text>
              </View>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{lastCompletedJob.freelancerInfo?.hourlyRate ? `$${lastCompletedJob.freelancerInfo.hourlyRate}/hr` : 'Not set'}</Text>
                <Text style={styles.statLabel}>Rate</Text>
              </View>
            </View>
            <View style={styles.descBox}>
              <Text style={styles.descLabel}>Last contract:</Text>
              <Text style={styles.descText}>{lastCompletedJob.description}</Text>
            </View>
            <TouchableOpacity
              style={styles.outlineBtn}
              onPress={() =>
                setHireFreelancer({
                  id: lastCompletedJob.freelancerInfo?.userId || lastCompletedJob.freelancerInfo?._id || lastCompletedJob.freelancerId,
                  name: lastCompletedJob.freelancerInfo?.name || 'Freelancer',
                })
              }>
              <Text style={styles.outlineBtnText}>Rehire</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={[styles.card, styles.emptyCard]}>
            <Icon name="users" size={36} color={Colors.gray400} style={styles.emptyIcon} />
            <Text style={styles.emptyTitle}>No past collaborators yet</Text>
            <Text style={styles.emptySub}>Once you complete a job, freelancers will appear here for easy rehiring.</Text>
          </View>
        )}

        {/* Personalized Talent */}
        <Text style={styles.sectionTitle}>Personalized Talent</Text>
        {freelancerProfilesData.length === 0 ? (
          <View style={[styles.card, styles.emptyCard]}>
            <Text style={styles.emptyTitle}>No freelancer profiles found.</Text>
          </View>
        ) : (
          <View style={styles.talentGrid}>
          {freelancerProfilesData.map((profile: any, index: number) => {
            const name = profile.name || 'Anonymous';
            const initials = getInitials(name);
            const bgColor = GRADIENT_COLORS[index % GRADIENT_COLORS.length];
            const rate = profile.hourlyRate ? `$${profile.hourlyRate}/hr` : 'Rate N/A';
            const skills = profile.skills?.slice(0, 3).join(', ') || 'No skills listed';
            return (
              <View key={profile._id} style={styles.talentCard}>
                <View style={styles.talentRow}>
                  <View style={[styles.avatar, { backgroundColor: bgColor }]}>
                    <Text style={styles.avatarText}>{initials}</Text>
                  </View>
                  <View style={styles.talentInfo}>
                    <Text style={styles.talentName} numberOfLines={1}>{name}</Text>
                    <Text style={styles.talentLocation} numberOfLines={1}>{profile.location || 'Location not set'}</Text>
                  </View>
                </View>
                <View style={styles.talentMeta}>
                  <Text style={styles.talentMetaKey}>Rate</Text>
                  <Text style={styles.talentMetaVal} numberOfLines={1}>{rate}</Text>
                </View>
                <View style={styles.talentMeta}>
                  <Text style={styles.talentMetaKey}>Skills</Text>
                  <Text style={styles.talentMetaVal} numberOfLines={1}>{skills}</Text>
                </View>
                <TouchableOpacity
                  style={styles.outlineBtn}
                  onPress={() => navigation.navigate('ClientFreelancerProfile', { userId: profile.userId || profile._id })}>
                  <Text style={styles.outlineBtnText}>View Profile</Text>
                </TouchableOpacity>
              </View>
            );
          })}
          </View>
        )}

        {/* More Freelancers Option at Bottom */}
        <TouchableOpacity
          style={styles.moreFreelancersBtn}
          onPress={() => navigation.navigate('ClientFindTalent')}>
          <Text style={styles.moreFreelancersBtnText}>More Freelancers</Text>
          <Icon name="arrow-right" size={16} color={Colors.accentNavy} />
        </TouchableOpacity>

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* Drawer Panel */}
      <ClientDrawer visible={drawerVisible} onClose={() => setDrawerVisible(false)} />

      {/* Hire for a Job Modal popup */}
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
  scroll: { flex: 1 },
  scrollContent: { padding: Spacing.lg },
  header: { marginBottom: Spacing.xl },
  welcomeText: { fontFamily: Fonts.family, fontSize: Typography['2xl'], fontWeight: Typography.bold, color: Colors.accentNavy },
  welcomeSub: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, marginTop: 4 },
  sectionTitle: { fontFamily: Fonts.family, fontSize: Typography.lg, fontWeight: Typography.semibold, color: Colors.accentNavy, marginBottom: Spacing.md, marginTop: Spacing.lg },
  card: { backgroundColor: Colors.white, borderRadius: BorderRadius.xl, padding: Spacing.lg, marginBottom: Spacing.md, borderWidth: 1, borderColor: Colors.gray200, ...Shadows.sm },
  overviewGrid: { gap: Spacing.md },
  overviewGridWide: { flexDirection: 'row', alignItems: 'stretch' },
  gridItem: { flex: 1, minWidth: 0 },
  flex1: { flex: 1, minWidth: 0 },
  talentGrid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.md },
  overviewCard: { backgroundColor: Colors.white, borderRadius: BorderRadius.xl, padding: Spacing.lg, borderWidth: 1, borderColor: Colors.gray200, ...Shadows.sm },
  overviewCardIcon: { width: 40, height: 40, borderRadius: BorderRadius.md, backgroundColor: '#eff6ff', justifyContent: 'center', alignItems: 'center', marginBottom: Spacing.sm },
  overviewCardTag: { fontFamily: Fonts.family, fontSize: Typography.xs, color: '#3b82f6', fontWeight: Typography.medium, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 },
  overviewCardTitle: { fontFamily: Fonts.family, fontSize: Typography.md, fontWeight: Typography.semibold, color: Colors.text, marginBottom: 4 },
  overviewCardSub: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, marginBottom: Spacing.md },
  emptyCard: { alignItems: 'center', padding: Spacing.xl },
  emptyIcon: {marginBottom: Spacing.md},
  emptyTitle: { fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.semibold, color: Colors.text, marginBottom: 4 },
  emptySub: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, textAlign: 'center' },
  dashedCard: { borderStyle: 'dashed', borderWidth: 2, borderColor: Colors.gray300, alignItems: 'center', justifyContent: 'center', minHeight: 120 },
  addIconWrap: { width: 48, height: 48, borderRadius: BorderRadius.full, backgroundColor: '#fff7ed', justifyContent: 'center', alignItems: 'center', marginBottom: Spacing.sm },
  addIcon: { fontFamily: Fonts.family, fontSize: 28, color: Colors.accent, fontWeight: Typography.bold },
  addLabel: { fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.semibold, color: Colors.accent },
  outlineBtn: { borderWidth: 2, borderColor: Colors.accentNavy, borderRadius: BorderRadius.lg, paddingVertical: 12, minHeight: 44, justifyContent: 'center', alignItems: 'center', marginTop: Spacing.md },
  outlineBtnText: { fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.accentNavy },
  profileRow: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.md },
  avatar: { width: 48, height: 48, borderRadius: BorderRadius.full, justifyContent: 'center', alignItems: 'center', marginRight: Spacing.md },
  avatarText: { color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.bold, fontSize: Typography.base },
  profileName: { fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.semibold, color: Colors.accentNavy },
  profileSub: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xl, marginBottom: Spacing.md },
  statItem: {},
  statValue: { fontFamily: Fonts.family, fontSize: Typography['2xl'], fontWeight: Typography.bold, color: Colors.accentNavy },
  statLabel: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary },
  descBox: { backgroundColor: Colors.primaryLight, borderRadius: BorderRadius.md, padding: Spacing.md, marginBottom: Spacing.sm },
  descLabel: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, marginBottom: 4 },
  descText: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.text, fontWeight: Typography.medium },
  talentCard: { flexGrow: 1, flexBasis: 280, minWidth: 0, backgroundColor: Colors.white, borderRadius: BorderRadius.xl, padding: Spacing.lg, marginBottom: Spacing.md, borderWidth: 1, borderColor: Colors.gray200, ...Shadows.sm },
  talentRow: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.md },
  talentInfo: { flex: 1 },
  talentName: { fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.semibold, color: Colors.accentNavy },
  talentLocation: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary },
  talentMeta: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  talentMetaKey: { marginRight: Spacing.sm, fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary },
  talentMetaVal: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.text, fontWeight: Typography.medium, maxWidth: '60%' },
  moreFreelancersBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingVertical: 14,
    borderWidth: 1.5,
    borderColor: Colors.accentNavy,
    borderRadius: BorderRadius.lg,
    marginTop: Spacing.lg,
    backgroundColor: Colors.white,
  },
  moreFreelancersBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
  },
});

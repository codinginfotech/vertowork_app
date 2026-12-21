import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatBudget } from '../../utils/currency';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { useCurrentJobsClients } from '../../hooks/useProfile';
import { SkeletonJobList } from '../../components/common/SkeletonLoader';
import ClientHeader from '../../components/common/ClientHeader';
import ClientDrawer from '../../components/common/ClientDrawer';
import { useNavigation } from '@react-navigation/native';
import { useActiveBusinessPageId } from '../../hooks/useAccount';
import { centeredContent } from './responsiveLayout';

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  active: { bg: '#dcfce7', text: '#16a34a' },
  open: { bg: '#dbeafe', text: '#2563eb' },
  completed: { bg: '#f3f4f6', text: '#6b7280' },
  pending: { bg: '#fef9c3', text: '#ca8a04' },
};

export default function ClientCurrentJobsScreen() {
  const navigation = useNavigation<any>();
  const [refreshing, setRefreshing] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);

  // A client account shows only its own jobs (website: business dashboard).
  const businessId = useActiveBusinessPageId();
  const { data, isLoading, isError, refetch } = useCurrentJobsClients(businessId);
  const jobs = data?.jobs || [];

  const goOverview = () => navigation.navigate('ClientHome', { screen: 'Overview' });

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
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
        <Text style={styles.pageTitle}>Current Jobs</Text>
        <Text style={styles.pageSub}>{jobs.length} active job{jobs.length !== 1 ? 's' : ''}</Text>

        {isError && jobs.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>Couldn't load current jobs</Text>
            <Text style={styles.emptySub}>Check your connection and pull down to try again.</Text>
          </View>
        ) : jobs.length === 0 ? (
          <View style={styles.emptyState}>
            <Icon name="clipboard" size={44} color={Colors.gray400} style={styles.emptyIcon} />
            <Text style={styles.emptyTitle}>No current jobs</Text>
            <Text style={styles.emptySub}>Post a job to start receiving proposals from talented freelancers.</Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={() => navigation.navigate('PostJob')}>
              <Text style={styles.primaryBtnText}>Post a Job</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.grid}>
          {jobs.map((job: any) => {
            const statusKey = (job.status || 'open').toLowerCase();
            const statusStyle = STATUS_COLORS[statusKey] || STATUS_COLORS.open;
            return (
              <View key={job._id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}>
                    <Text style={[styles.statusText, { color: statusStyle.text }]}>
                      {job.status || 'Open'}
                    </Text>
                  </View>
                  <Text style={styles.cardDate} numberOfLines={1}>
                    {job.createdAt ? new Date(job.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}
                  </Text>
                </View>
                <Text style={styles.cardTitle}>{job.title}</Text>
                {job.category && <Text style={styles.cardCategory}>{job.category}{job.subCategory ? ` · ${job.subCategory}` : ''}</Text>}
                <Text style={styles.cardDesc} numberOfLines={2}>{job.description}</Text>
                <View style={styles.cardMeta}>
                  {job.budget != null && (
                    <View style={styles.metaItem}>
                      <Text style={styles.metaLabel}>Budget</Text>
                      <Text style={styles.metaValue}>{formatBudget(job.budget, job.currency)}</Text>
                    </View>
                  )}
                  {job.proposalCount != null && (
                    <View style={styles.metaItem}>
                      <Text style={styles.metaLabel}>Proposals</Text>
                      <Text style={styles.metaValue}>{job.proposalCount}</Text>
                    </View>
                  )}
                  {job.experienceLevel && (
                    <View style={styles.metaItem}>
                      <Text style={styles.metaLabel}>Level</Text>
                      <Text style={styles.metaValue}>{job.experienceLevel}</Text>
                    </View>
                  )}
                </View>
                {job.skills?.length > 0 && (
                  <View style={styles.skillsRow}>
                    {job.skills.slice(0, 4).map((s: string) => (
                      <View key={s} style={styles.skillChip}>
                        <Text style={styles.skillChipText}>{s}</Text>
                      </View>
                    ))}
                  </View>
                )}
                <TouchableOpacity
                  style={styles.outlineBtn}
                  onPress={() => {
                    // Navigate to view proposals or corresponding workspace chat if assigned
                    if (job.assignedFreelancerId) {
                      navigation.navigate('ChatDetail', {
                        chatId: job.chatId,
                        otherUserId: job.assignedFreelancerId,
                        otherUserName: job.freelancerInfo?.name || 'Freelancer',
                        jobId: job._id,
                      });
                    } else {
                      // Open the applicants view (website: current-jobs/[id])
                      navigation.navigate('ClientJobDetail', {
                        jobId: job._id,
                        jobTitle: job.title,
                        budget: job.budget,
                        currency: job.currency,
                        status: job.status,
                        proposalCount: job.proposalCount,
                      });
                    }
                  }}>
                  <Text style={styles.outlineBtnText}>
                    {job.assignedFreelancerId
                      ? 'Open Workspace Chat'
                      : `View Applicants (${job.proposalCount || 0})`}
                  </Text>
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
  emptySub: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, textAlign: 'center', marginBottom: Spacing.xl, paddingHorizontal: 20 },
  primaryBtn: { minHeight: 44, justifyContent: 'center', maxWidth: '100%', backgroundColor: Colors.accent, borderRadius: BorderRadius.lg, paddingVertical: 14, paddingHorizontal: 32 },
  primaryBtnText: { color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.bold, fontSize: Typography.base },
  card: { flexGrow: 1, flexBasis: 300, minWidth: 0, backgroundColor: Colors.white, borderRadius: BorderRadius.xl, padding: Spacing.lg, marginBottom: Spacing.md, borderWidth: 1, borderColor: Colors.gray200, ...Shadows.sm },
  cardHeader: { flexDirection: 'row', gap: Spacing.sm, justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.sm },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full },
  statusText: { fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.semibold, textTransform: 'capitalize' },
  cardDate: { flexShrink: 1, fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted },
  cardTitle: { fontFamily: Fonts.family, fontSize: Typography.md, fontWeight: Typography.bold, color: Colors.accentNavy, marginBottom: 4 },
  cardCategory: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.accent, fontWeight: Typography.medium, marginBottom: 6 },
  cardDesc: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, lineHeight: 20, marginBottom: Spacing.md },
  cardMeta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.xl, rowGap: Spacing.sm, marginBottom: Spacing.md },
  metaItem: {},
  metaLabel: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary },
  metaValue: { fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.accentNavy },
  skillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: Spacing.md },
  skillChip: { backgroundColor: Colors.primaryLight, paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full },
  skillChipText: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary },
  outlineBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.sm, borderWidth: 2, borderColor: Colors.accentNavy, borderRadius: BorderRadius.lg, paddingVertical: 12, alignItems: 'center' },
  outlineBtnText: { fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.accentNavy },
});

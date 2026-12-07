import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { useCompletedJobs } from '../../hooks/useProfile';
import { SkeletonJobList } from '../../components/common/SkeletonLoader';
import ClientHeader from '../../components/common/ClientHeader';
import ClientDrawer from '../../components/common/ClientDrawer';
import HireForJobModal from '../../components/common/HireForJobModal';
import { useActiveBusinessPageId } from '../../hooks/useAccount';
import { useNavigation } from '@react-navigation/native';
import { formatBudget } from '../../utils/currency';

const getInitials = (name: string = '') => {
  const p = name.trim().split(/\s+/);
  return p.length >= 2 ? (p[0][0] + p[p.length - 1][0]).toUpperCase() : name.substring(0, 2).toUpperCase();
};

const AVATAR_COLORS = ['#6366f1', '#22c55e', '#f97316', '#3b82f6', '#ec4899', '#14b8a6'];

export default function ClientCompletedJobsScreen() {
  const navigation = useNavigation<any>();
  const { width } = useWindowDimensions();
  const [refreshing, setRefreshing] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [page, setPage] = useState(1);

  // Rehire modal state
  const [hireFreelancer, setHireFreelancer] = useState<{ id: string; name: string } | null>(null);

  const businessId = useActiveBusinessPageId();
  const { data, isLoading, isError, refetch } = useCompletedJobs(page, 10, businessId);
  const jobs = data?.jobs || [];
  const total: number = data?.pagination?.total ?? jobs.length;
  const totalPages: number = data?.pagination?.totalPages ?? 1;

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ClientHeader showMenu={true} onMenuPress={() => setDrawerVisible(true)} />
        <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
          <SkeletonJobList count={3} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Header */}
      <ClientHeader showMenu={true} onMenuPress={() => setDrawerVisible(true)} />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accent} />}>
        <Text style={styles.pageTitle}>Completed Jobs</Text>
        <Text style={styles.pageSub}>{total} completed project{total !== 1 ? 's' : ''}</Text>

        {isError && jobs.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>Couldn't load completed jobs</Text>
            <Text style={styles.emptySub}>Check your connection and pull down to try again.</Text>
          </View>
        ) : jobs.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyEmoji}>✅</Text>
            <Text style={styles.emptyTitle}>No completed jobs yet</Text>
            <Text style={styles.emptySub}>Your completed projects with freelancers will appear here once they're finished.</Text>
          </View>
        ) : (
          jobs.map((job: any, index: number) => {
            const freelancer = job.freelancerInfo || {};
            const bgColor = AVATAR_COLORS[index % AVATAR_COLORS.length];
            return (
              <View key={job._id} style={styles.card}>
                {/* Freelancer row */}
                <View style={styles.freelancerRow}>
                  <View style={[styles.avatar, { backgroundColor: bgColor }]}>
                    <Text style={styles.avatarText}>{getInitials(freelancer.name)}</Text>
                  </View>
                  <View style={styles.freelancerInfo}>
                    <Text
                      style={styles.freelancerName}
                      onPress={freelancer.accountType === 'agency' && freelancer.slug ? () => navigation.navigate('AgencyProfile', { slug: freelancer.slug }) : undefined}>
                      {freelancer.name || 'Anonymous'}
                      {freelancer.accountType === 'agency' ? ' (Agency)' : ''}
                    </Text>
                    <Text style={styles.freelancerLocation}>{freelancer.location || 'Unknown'}</Text>
                  </View>
                  <View style={styles.completedBadge}>
                    <Text style={styles.completedText}>✓ Done</Text>
                  </View>
                </View>

                {/* Job details */}
                <Text style={styles.jobTitle}>{job.title || job.description?.substring(0, 60)}</Text>

                {/* Stats */}
                <View style={styles.statsRow}>
                  {freelancer.hourlyRate && (
                    <View style={styles.statItem}>
                      <Text style={styles.statValue}>${freelancer.hourlyRate}/hr</Text>
                      <Text style={styles.statLabel}>Rate</Text>
                    </View>
                  )}
                  {freelancer.completedJobs != null && (
                    <View style={styles.statItem}>
                      <Text style={styles.statValue}>{freelancer.completedJobs}</Text>
                      <Text style={styles.statLabel}>Jobs done</Text>
                    </View>
                  )}
                  {job.totalEarned != null && (
                    <View style={styles.statItem}>
                      <Text style={styles.statValue}>{formatBudget(job.totalEarned, job.currency || 'INR')}</Text>
                      <Text style={styles.statLabel}>Paid</Text>
                    </View>
                  )}
                </View>

                {/* Last contract */}
                {job.description && (
                  <View style={styles.descBox}>
                    <Text style={styles.descLabel}>Project:</Text>
                    <Text style={styles.descText} numberOfLines={2}>{job.description}</Text>
                  </View>
                )}

                <TouchableOpacity
                  style={styles.rehireBtn}
                  onPress={() =>
                    setHireFreelancer({
                      id: freelancer.userId || freelancer._id || job.freelancerId,
                      name: freelancer.name || 'Freelancer',
                    })
                  }>
                  <Text style={styles.rehireBtnText}>Rehire Freelancer</Text>
                </TouchableOpacity>
              </View>
            );
          })
        )}
        {totalPages > 1 && (
          <View style={styles.pager}>
            <TouchableOpacity
              style={[styles.pagerBtn, page <= 1 && styles.pagerBtnDisabled]}
              disabled={page <= 1}
              onPress={() => setPage(p => p - 1)}>
              <Text style={styles.pagerBtnText}>Previous</Text>
            </TouchableOpacity>
            <Text style={styles.pagerText}>Page {page} of {totalPages}</Text>
            <TouchableOpacity
              style={[styles.pagerBtn, page >= totalPages && styles.pagerBtnDisabled]}
              disabled={page >= totalPages}
              onPress={() => setPage(p => p + 1)}>
              <Text style={styles.pagerBtnText}>Next</Text>
            </TouchableOpacity>
          </View>
        )}
        <View style={{ height: 24 }} />
      </ScrollView>

      {/* Drawer */}
      <ClientDrawer visible={drawerVisible} onClose={() => setDrawerVisible(false)} />

      {/* Hire Modal popup */}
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
  pageTitle: { fontFamily: Fonts.family, fontSize: Typography['2xl'], fontWeight: Typography.bold, color: Colors.accentNavy },
  pageSub: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, marginBottom: Spacing.lg, marginTop: 4 },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyEmoji: { fontFamily: Fonts.family, fontSize: 60, marginBottom: Spacing.md },
  emptyTitle: { fontFamily: Fonts.family, fontSize: Typography.xl, fontWeight: Typography.bold, color: Colors.accentNavy, marginBottom: 8 },
  emptySub: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, textAlign: 'center', paddingHorizontal: 20 },
  card: { backgroundColor: Colors.white, borderRadius: BorderRadius.xl, padding: Spacing.lg, marginBottom: Spacing.md, borderWidth: 1, borderColor: Colors.gray200, ...Shadows.sm },
  freelancerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.md },
  avatar: { width: 44, height: 44, borderRadius: BorderRadius.full, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.bold, fontSize: Typography.base },
  freelancerInfo: { flex: 1, marginLeft: Spacing.md },
  freelancerName: { fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.semibold, color: Colors.accentNavy },
  freelancerLocation: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary },
  completedBadge: { backgroundColor: '#dcfce7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full },
  completedText: { fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.semibold, color: '#16a34a' },
  jobTitle: { fontFamily: Fonts.family, fontSize: Typography.md, fontWeight: Typography.bold, color: Colors.accentNavy, marginBottom: Spacing.md },
  statsRow: { flexDirection: 'row', gap: Spacing.xl, marginBottom: Spacing.md },
  statItem: {},
  statValue: { fontFamily: Fonts.family, fontSize: Typography.lg, fontWeight: Typography.bold, color: Colors.accentNavy },
  statLabel: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary },
  descBox: { backgroundColor: Colors.primaryLight, borderRadius: BorderRadius.md, padding: Spacing.md, marginBottom: Spacing.md },
  descLabel: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, marginBottom: 2 },
  descText: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.text },
  rehireBtn: { borderWidth: 2, borderColor: Colors.accentNavy, borderRadius: BorderRadius.lg, paddingVertical: 12, alignItems: 'center' },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Spacing.sm },
  pagerBtn: { borderWidth: 1, borderColor: Colors.accentNavy, borderRadius: BorderRadius.lg, paddingVertical: 8, paddingHorizontal: 14 },
  pagerBtnDisabled: { opacity: 0.4 },
  pagerBtnText: { fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.accentNavy },
  pagerText: { fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary },
  rehireBtnText: { fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.accentNavy },
});

import React, {useState, useEffect} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  TextInput,
  useWindowDimensions,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import {useNavigation} from '@react-navigation/native';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {useFreelancerCurrentJobs} from '../../hooks/useProfile';
import {SkeletonJobList} from '../../components/common/SkeletonLoader';
import JobDetailsDrawer, {OverviewJob} from '../../components/common/JobDetailsDrawer';
import {formatBudget, getCurrencySymbol} from '../../utils/currency';
import ScreenHeader from '../../components/common/ScreenHeader';
import {getPrivacyAwareName} from '../../utils/chatUtils';

const getInitials = (name: string) => {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};

export default function FreelancerCurrentJobsScreen() {
  const navigation = useNavigation<any>();
  const {width} = useWindowDimensions();
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [detailsJob, setDetailsJob] = useState<OverviewJob | null>(null);
  const [detailsVisible, setDetailsVisible] = useState(false);

  const openJobDetails = (job: any) => {
    setDetailsJob({
      id: job._id,
      title: job.title,
      budget: job.budget ? formatBudget(job.budget, job.currency || 'INR') : 'Not specified',
      currency: job.currency,
      category: job.subCategory || job.category || 'General',
      description: job.description || 'No description provided.',
      skills: job.skills || [],
      hasApplied: true,
    });
    setDetailsVisible(true);
  };
  const [filterStatus, setFilterStatus] = useState<'all' | 'in-progress' | 'review'>('all');
  const [page, setPage] = useState(1);

  const {data, isLoading, refetch} = useFreelancerCurrentJobs(page, 10);

  const jobs = data?.jobs || [];
  const stats = data?.stats || {totalCurrent: 0, totalEarning: 0, avgCompletion: 0};
  // Totals are in the jobs' currency (INR when the jobs don't say).
  const totalsSymbol = getCurrencySymbol(jobs.find((j: any) => j.currency)?.currency || 'INR');
  const pagination = data?.pagination || {totalPages: 1};

  // Tab screen: the back arrow returns to the Overview tab (the home).
  const handleBack = () => {
    navigation.navigate('FreelancerHome', {screen: 'Overview'});
  };
  const isWide = width >= 600;

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const getStatusBadge = (job: any) => {
    if (job.submittedForReview) {
      return {text: 'Under Review', bg: '#fef9c3', textCol: '#ca8a04'};
    }
    if (job.status === 'in-progress') {
      return {text: 'In Progress', bg: '#e0f2fe', textCol: '#0369a1'};
    }
    return {text: 'Pending', bg: '#f3f4f6', textCol: '#4b5563'};
  };

  const filteredJobs = jobs.filter((job: any) => {
    const matchesSearch =
      job.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (job.clientInfo?.name ? getPrivacyAwareName({name: job.clientInfo.name, role: 'client'}, 'freelancer') : '').toLowerCase().includes(searchQuery.toLowerCase());

    const matchesFilter =
      filterStatus === 'all'
        ? true
        : filterStatus === 'review'
        ? job.submittedForReview
        : !job.submittedForReview && job.status === 'in-progress';

    return matchesSearch && matchesFilter;
  });

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScreenHeader title="Current Jobs" onBack={handleBack} applyTopInset={false} />

      {isLoading && page === 1 ? (
        <ScrollView
          style={styles.container}
          contentContainerStyle={isWide && styles.wideContent}
          showsVerticalScrollIndicator={false}>
          <SkeletonJobList count={4} />
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scrollContent, isWide && styles.wideContent]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accentNavy} />}>
          
          <Text style={styles.pageSub}>Manage your ongoing projects and contracts</Text>

        {/* Stats Section */}
        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Active Jobs</Text>
            <Text style={styles.statValue}>{stats.totalCurrent}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Total Potential</Text>
            <Text style={[styles.statValue, {color: Colors.success}]}>
              {totalsSymbol}
              {stats.totalEarning ? Number(stats.totalEarning).toLocaleString('en-IN') : '0'}
            </Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Avg. Progress</Text>
            <Text style={styles.statValue}>{stats.avgCompletion || 0}%</Text>
          </View>
        </View>

        {/* Search and Filter */}
        <View style={styles.searchFilterCard}>
          <View style={styles.searchContainer}>
            <Icon name="search" size={18} color={Colors.textSecondary} style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search jobs or clients..."
              placeholderTextColor={Colors.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>

          <View style={styles.filterTabs}>
            <TouchableOpacity
              style={[styles.filterTab, filterStatus === 'all' && styles.filterTabActiveNavy]}
              onPress={() => setFilterStatus('all')}>
              <Text style={[styles.filterTabText, filterStatus === 'all' && styles.filterTabTextActiveNavy]}>All Status</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.filterTab, filterStatus === 'in-progress' && styles.filterTabActiveNavy]}
              onPress={() => setFilterStatus('in-progress')}>
              <Text style={[styles.filterTabText, filterStatus === 'in-progress' && styles.filterTabTextActiveNavy]}>In Progress</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.filterTab, filterStatus === 'review' && styles.filterTabActiveOrange]}
              onPress={() => setFilterStatus('review')}>
              <Text style={[styles.filterTabText, filterStatus === 'review' && styles.filterTabTextActiveOrange]}>Under Review</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Jobs List */}
        {filteredJobs.length === 0 ? (
          <View style={styles.emptyState}>
            <Icon name="search" size={48} color={Colors.textMuted} style={styles.emptyIcon} />
            <Text style={styles.emptyTitle}>No jobs found</Text>
            <Text style={styles.emptySub}>Try adjusting your search or filters to find your active contracts.</Text>
          </View>
        ) : (
          filteredJobs.map((job: any) => {
            const status = getStatusBadge(job);
            // Freelancers see client initials only.
            const clientName = job.clientInfo?.name ? getPrivacyAwareName({name: job.clientInfo.name, role: 'client'}, 'freelancer') : 'Client';
            const earned = job.submittedForReview ? job.budget : 0;
            const lastUpdate = job.updatedAt
              ? new Date(job.updatedAt).toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric'})
              : 'N/A';

            return (
              <View key={job._id} style={styles.jobCard}>
                <View style={styles.cardHeader}>
                  <View style={styles.clientRow}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{getInitials(clientName)}</Text>
                    </View>
                    <View style={styles.clientText}>
                      <Text style={styles.jobTitle} numberOfLines={1}>{job.title}</Text>
                      <Text style={styles.clientName} numberOfLines={1}>{clientName}</Text>
                    </View>
                  </View>
                  <View style={[styles.statusBadge, {backgroundColor: status.bg}]}>
                    <Text style={[styles.statusText, {color: status.textCol}]}>{status.text}</Text>
                  </View>
                </View>

                <Text style={styles.description} numberOfLines={3}>{job.description}</Text>

                <View style={styles.infoRow}>
                  <View style={styles.infoCol}>
                    <Text style={styles.infoLabel}>Budget</Text>
                    <Text style={styles.infoValue}>{formatBudget(job.budget, job.currency || 'INR')}</Text>
                  </View>
                  <View style={styles.infoCol}>
                    <Text style={styles.infoLabel}>Earned</Text>
                    <Text style={[styles.infoValue, {color: Colors.success}]}>{formatBudget(earned, job.currency || 'INR')}</Text>
                  </View>
                  <View style={styles.infoCol}>
                    <Text style={styles.infoLabel}>Duration</Text>
                    <Text style={styles.infoValue}>
                      {job.projectDuration || 'Not specified'}
                    </Text>
                  </View>
                  <View style={styles.infoCol}>
                    <Text style={styles.infoLabel}>Last Update</Text>
                    <Text style={styles.infoValue}>{lastUpdate}</Text>
                  </View>
                </View>

                <View style={styles.cardActions}>
                  <TouchableOpacity
                    style={styles.outlineBtn}
                    onPress={() => openJobDetails(job)}
                    activeOpacity={0.85}>
                    <Text style={styles.outlineBtnText}>View Details</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <View style={styles.pagination}>
            <TouchableOpacity
              style={[styles.pageBtn, page === 1 && styles.pageBtnDisabled]}
              disabled={page === 1}
              onPress={() => setPage((p) => Math.max(1, p - 1))}>
              <Text style={styles.pageBtnText}>Previous</Text>
            </TouchableOpacity>
            <Text style={styles.pageInfo}>
              Page {page} of {pagination.totalPages}
            </Text>
            <TouchableOpacity
              style={[styles.pageBtn, page === pagination.totalPages && styles.pageBtnDisabled]}
              disabled={page === pagination.totalPages}
              onPress={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}>
              <Text style={styles.pageBtnText}>Next</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{height: 24}} />
      </ScrollView>
      )}

      <JobDetailsDrawer
        visible={detailsVisible}
        job={detailsJob}
        showApply={false}
        onClose={() => {
          setDetailsVisible(false);
          setDetailsJob(null);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.primaryLight},
  scrollContent: {padding: Spacing.lg},
  wideContent: {width: '100%', maxWidth: 720, alignSelf: 'center'},
  loader: {flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.primaryLight},
  loaderText: {marginTop: 12, color: Colors.textSecondary, fontFamily: Fonts.family, fontSize: Typography.sm},
  pageTitle: {fontFamily: Fonts.family, fontSize: Typography['2xl'], fontWeight: Typography.bold, color: Colors.text},
  pageSub: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, marginTop: 4, marginBottom: Spacing.lg},
  
  // Stats
  statsContainer: {flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md, marginBottom: Spacing.lg},
  statCard: {flexGrow: 1, flexBasis: 90, minWidth: 90, backgroundColor: Colors.white, borderRadius: BorderRadius.xl, padding: Spacing.md, ...Shadows.sm, borderWidth: 1, borderColor: Colors.gray200},
  statLabel: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, fontWeight: Typography.medium, marginBottom: 4},
  statValue: {fontFamily: Fonts.family, fontSize: Typography.lg, fontWeight: Typography.bold, color: Colors.text},

  // Search & Filter
  searchFilterCard: {backgroundColor: Colors.white, borderRadius: BorderRadius.xl, padding: Spacing.md, marginBottom: Spacing.lg, ...Shadows.sm, borderWidth: 1, borderColor: Colors.gray200},
  searchContainer: {flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.primaryLight, borderRadius: BorderRadius.lg, paddingHorizontal: Spacing.sm, height: 48, marginBottom: Spacing.md},
  searchIcon: {marginRight: Spacing.xs},
  searchInput: {flex: 1, color: Colors.text, fontFamily: Fonts.family, fontSize: Typography.base},
  filterTabs: {flexDirection: 'row', gap: Spacing.xs},
  filterTab: {flex: 1, minHeight: 44, paddingVertical: 8, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderRadius: BorderRadius.md, backgroundColor: Colors.primaryLight},
  filterTabActiveNavy: {backgroundColor: Colors.accentNavyGlow},
  filterTabTextActiveNavy: {color: Colors.accentNavy, fontFamily: Fonts.family, fontWeight: Typography.bold},
  filterTabActiveOrange: {backgroundColor: Colors.accentGlow},
  filterTabTextActiveOrange: {color: Colors.accent, fontFamily: Fonts.family, fontWeight: Typography.bold},
  filterTabText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, fontWeight: Typography.medium},

  // Empty State
  emptyState: {alignItems: 'center', paddingVertical: 60},
  emptyIcon: {marginBottom: Spacing.md},
  emptyTitle: {fontFamily: Fonts.family, fontSize: Typography.lg, fontWeight: Typography.bold, color: Colors.text, marginBottom: 8},
  emptySub: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, textAlign: 'center', paddingHorizontal: 20},

  // Job Cards
  jobCard: {backgroundColor: Colors.white, borderRadius: BorderRadius.xl, padding: Spacing.lg, marginBottom: Spacing.md, ...Shadows.sm, borderWidth: 1, borderColor: Colors.gray200},
  cardHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: Spacing.md},
  clientRow: {flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, flex: 1, marginRight: Spacing.sm},
  clientText: {flex: 1, minWidth: 0},
  avatar: {width: 40, height: 40, borderRadius: BorderRadius.full, backgroundColor: Colors.accent, justifyContent: 'center', alignItems: 'center'},
  avatarText: {color: Colors.white, fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.bold},
  jobTitle: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.bold, color: Colors.text},
  clientName: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 2},
  statusBadge: {paddingHorizontal: 8, paddingVertical: 4, borderRadius: BorderRadius.full},
  statusText: {fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.semibold},
  description: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, lineHeight: 20, marginBottom: Spacing.lg},

  // Info details
  infoRow: {flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md, borderTopWidth: 1, borderTopColor: Colors.gray200, paddingTop: Spacing.md, marginBottom: Spacing.lg},
  infoCol: {flex: 1, minWidth: '40%'},
  infoLabel: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted, marginBottom: 2},
  infoValue: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.text},

  // Actions
  cardActions: {flexDirection: 'row', gap: Spacing.sm},
  outlineBtn: {flex: 1, height: 44, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: '#1B365D', justifyContent: 'center', alignItems: 'center'},
  outlineBtnText: {color: '#1B365D', fontFamily: Fonts.family, fontWeight: Typography.semibold, fontSize: Typography.sm},
  primaryBtn: {flex: 1, height: 44, borderRadius: BorderRadius.lg, backgroundColor: Colors.accent, justifyContent: 'center', alignItems: 'center'},
  primaryBtnText: {color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.semibold, fontSize: Typography.sm},

  // Pagination
  pagination: {flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, justifyContent: 'space-between', alignItems: 'center', marginTop: Spacing.lg},
  pageBtn: {minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: BorderRadius.lg, backgroundColor: Colors.white, borderWidth: 1, borderColor: Colors.gray300},
  pageBtnDisabled: {opacity: 0.5},
  pageBtnText: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.textSecondary},
  pageInfo: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary},
});

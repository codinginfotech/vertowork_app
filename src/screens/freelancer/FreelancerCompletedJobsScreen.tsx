import React, {useState} from 'react';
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
import {useFreelancerCompletedJobs} from '../../hooks/useProfile';
import {SkeletonJobList} from '../../components/common/SkeletonLoader';
import {formatBudget, getCurrencySymbol} from '../../utils/currency';
import {getPrivacyAwareName} from '../../utils/chatUtils';
import ScreenHeader from '../../components/common/ScreenHeader';

// Privacy rule: freelancers only ever see a client's initials.
const clientInitials = (job: any) =>
  job.clientInfo?.name && job.clientInfo.name !== 'Unknown'
    ? getPrivacyAwareName({name: job.clientInfo.name, role: 'client'}, 'freelancer')
    : 'Client';

const getInitials = (name: string) => {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};

const renderStars = (rating: number) => {
  return Array.from({length: 5}, (_, i) => (
    <Text key={i} style={{color: i < Math.round(rating) ? '#f59e0b' : '#d1d5db', fontFamily: Fonts.family, fontSize: 14}}>★</Text>
  ));
};

export default function FreelancerCompletedJobsScreen() {
  const navigation = useNavigation<any>();
  const {width} = useWindowDimensions();
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'earnings' | 'rating'>('date');
  const [page, setPage] = useState(1);

  const {data, isLoading, refetch} = useFreelancerCompletedJobs(page, 10);

  const jobs = data?.jobs || [];
  const stats = data?.stats || {totalCompleted: 0, totalEarned: 0, averageRating: 0};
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

  const filteredJobs = jobs.filter(
    (job: any) =>
      job.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      clientInitials(job).toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const sortedJobs = [...filteredJobs].sort((a: any, b: any) => {
    switch (sortBy) {
      case 'date':
        return new Date(b.completedAt || 0).getTime() - new Date(a.completedAt || 0).getTime();
      case 'earnings':
        return (b.finalAmount || b.budget || 0) - (a.finalAmount || a.budget || 0);
      case 'rating':
        return (b.clientReview?.rating || 0) - (a.clientReview?.rating || 0);
      default:
        return 0;
    }
  });

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScreenHeader title="Completed Jobs" onBack={handleBack} applyTopInset={false} />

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

          <Text style={styles.pageSub}>View your successfully completed projects and client reviews</Text>

        {/* Stats */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Icon name="check-circle" size={20} color={Colors.accentNavy} style={styles.statIcon} />
            <Text style={styles.statValue}>{stats.totalCompleted}</Text>
            <Text style={styles.statLabel}>Total Completed</Text>
          </View>
          <View style={styles.statCard}>
            <Icon name="trending-up" size={20} color={Colors.success} style={styles.statIcon} />
            <Text style={[styles.statValue, {color: Colors.success}]}>{totalsSymbol}{Number(stats.totalEarned || 0).toLocaleString('en-IN')}</Text>
            <Text style={styles.statLabel}>Total Earned</Text>
          </View>
          <View style={styles.statCard}>
            <Icon name="star" size={20} color={'#F59E0B'} style={styles.statIcon} />
            <Text style={styles.statValue}>{stats.averageRating?.toFixed(1) || '0.0'}</Text>
            <Text style={styles.statLabel}>Avg. Rating</Text>
          </View>
        </View>

        {/* Search & Sort */}
        <View style={styles.searchFilterCard}>
          <View style={styles.searchContainer}>
            <Icon name="search" size={18} color={Colors.textSecondary} style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search completed jobs or clients..."
              placeholderTextColor={Colors.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
          <View style={styles.sortRow}>
            <Text style={styles.sortLabel}>Sort by:</Text>
            {(['date', 'earnings', 'rating'] as const).map((option) => {
              const isActive = sortBy === option;
              const isOrange = option === 'earnings';
              const tabStyle = isActive
                ? (isOrange ? styles.sortTabActiveOrange : styles.sortTabActiveNavy)
                : null;
              const textStyle = isActive
                ? (isOrange ? styles.sortTabTextActiveOrange : styles.sortTabTextActiveNavy)
                : null;
              return (
                <TouchableOpacity
                  key={option}
                  style={[styles.sortTab, tabStyle]}
                  onPress={() => setSortBy(option)}>
                  <Text style={[styles.sortTabText, textStyle]}>
                    {option.charAt(0).toUpperCase() + option.slice(1)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Jobs List */}
        {sortedJobs.length === 0 ? (
          <View style={styles.emptyState}>
            <Icon name="award" size={48} color={Colors.textMuted} style={styles.emptyIcon} />
            <Text style={styles.emptyTitle}>No completed jobs found</Text>
            <Text style={styles.emptySub}>Complete your first job to see it here.</Text>
          </View>
        ) : (
          sortedJobs.map((job: any) => {
            const clientName = clientInitials(job);
            const earned = job.finalAmount || job.budget || 0;
            const rating = job.clientReview?.rating || 0;
            const reviewText = job.clientReview?.comment;
            const completedDate = job.completedAt
              ? new Date(job.completedAt).toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric'})
              : 'N/A';
            const duration = job.durationInDays ? `${job.durationInDays} days` : 'N/A';

            return (
              <View key={job._id} style={styles.jobCard}>
                <View style={styles.cardHeader}>
                  <View style={styles.clientRow}>
                    <View style={[styles.avatar, {backgroundColor: '#8b5cf6'}]}>
                      <Text style={styles.avatarText}>{getInitials(clientName)}</Text>
                    </View>
                    <View style={styles.clientInfo}>
                      <Text style={styles.jobTitle} numberOfLines={2}>{job.title}</Text>
                      <Text style={styles.clientName} numberOfLines={1}>{clientName}</Text>
                    </View>
                  </View>
                  {rating > 0 && (
                    <View style={styles.ratingRow}>
                      <View style={styles.starsContainer}>{renderStars(rating)}</View>
                      <Text style={styles.ratingText}>{rating.toFixed(1)}</Text>
                    </View>
                  )}
                </View>

                {reviewText && (
                  <View style={styles.reviewBox}>
                    <Text style={styles.reviewText}>"{reviewText}"</Text>
                  </View>
                )}

                {job.skills?.length > 0 && (
                  <View style={styles.skillsRow}>
                    {job.skills.slice(0, 4).map((skill: string) => (
                      <View key={skill} style={styles.skillChip}>
                        <Text style={styles.skillChipText}>{skill}</Text>
                      </View>
                    ))}
                  </View>
                )}

                <View style={styles.metaRow}>
                  <View style={styles.metaItem}>
                    <Icon name="calendar" size={14} color={Colors.textMuted} />
                    <View style={styles.metaTextCol}>
                      <Text style={styles.metaLabel}>Completed</Text>
                      <Text style={styles.metaValue}>{completedDate}</Text>
                    </View>
                  </View>
                  <View style={styles.metaItem}>
                    <Icon name="dollar-sign" size={14} color={Colors.textMuted} />
                    <View style={styles.metaTextCol}>
                      <Text style={styles.metaLabel}>Earned</Text>
                      <Text style={[styles.metaValue, {color: Colors.success}]}>{formatBudget(earned, job.currency || 'INR')}</Text>
                    </View>
                  </View>
                  <View style={styles.metaItem}>
                    <Icon name="clock" size={14} color={Colors.textMuted} />
                    <View style={styles.metaTextCol}>
                      <Text style={styles.metaLabel}>Duration</Text>
                      <Text style={styles.metaValue}>{duration}</Text>
                    </View>
                  </View>
                  <View style={styles.metaItem}>
                    <Icon name="briefcase" size={14} color={Colors.textMuted} />
                    <View style={styles.metaTextCol}>
                      <Text style={styles.metaLabel}>Budget</Text>
                      <Text style={styles.metaValue}>{formatBudget(job.budget, job.currency || 'INR')}</Text>
                    </View>
                  </View>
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
              onPress={() => setPage(p => Math.max(1, p - 1))}>
              <Text style={styles.pageBtnText}>Previous</Text>
            </TouchableOpacity>
            <Text style={styles.pageInfo}>
              {page} / {pagination.totalPages}
            </Text>
            <TouchableOpacity
              style={[styles.pageBtn, page === pagination.totalPages && styles.pageBtnDisabled]}
              disabled={page === pagination.totalPages}
              onPress={() => setPage(p => Math.min(pagination.totalPages, p + 1))}>
              <Text style={styles.pageBtnText}>Next</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{height: 24}} />
      </ScrollView>
      )}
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

  statsRow: {flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md, marginBottom: Spacing.lg},
  statCard: {flexGrow: 1, flexBasis: 90, minWidth: 90, backgroundColor: Colors.white, borderRadius: BorderRadius.xl, padding: Spacing.md, alignItems: 'center', ...Shadows.sm, borderWidth: 1, borderColor: Colors.gray200},
  statIcon: {marginBottom: 6},
  statValue: {fontFamily: Fonts.family, fontSize: Typography.lg, fontWeight: Typography.bold, color: Colors.text},
  statLabel: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, textAlign: 'center', marginTop: 2},

  searchFilterCard: {backgroundColor: Colors.white, borderRadius: BorderRadius.xl, padding: Spacing.md, marginBottom: Spacing.lg, ...Shadows.sm, borderWidth: 1, borderColor: Colors.gray200},
  searchContainer: {flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.primaryLight, borderRadius: BorderRadius.lg, paddingHorizontal: Spacing.sm, height: 44, marginBottom: Spacing.md},
  searchIcon: {marginRight: Spacing.xs},
  searchInput: {flex: 1, color: Colors.text, fontFamily: Fonts.family, fontSize: Typography.base},
  sortRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.xs},
  sortLabel: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted, marginRight: 4},
  sortTab: {minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: BorderRadius.full, backgroundColor: Colors.primaryLight},
  sortTabActiveNavy: {backgroundColor: Colors.accentNavyGlow},
  sortTabTextActiveNavy: {color: Colors.accentNavy, fontFamily: Fonts.family, fontWeight: Typography.bold},
  sortTabActiveOrange: {backgroundColor: Colors.accentGlow},
  sortTabTextActiveOrange: {color: Colors.accent, fontFamily: Fonts.family, fontWeight: Typography.bold},
  sortTabText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, fontWeight: Typography.medium},

  emptyState: {alignItems: 'center', paddingVertical: 60},
  emptyIcon: {marginBottom: Spacing.md},
  emptyTitle: {fontFamily: Fonts.family, fontSize: Typography.lg, fontWeight: Typography.bold, color: Colors.text, marginBottom: 8},
  emptySub: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, textAlign: 'center'},

  jobCard: {backgroundColor: Colors.white, borderRadius: BorderRadius.xl, padding: Spacing.lg, marginBottom: Spacing.md, ...Shadows.sm, borderWidth: 1, borderColor: Colors.gray200},
  cardHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: Spacing.md},
  clientRow: {flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm, flex: 1, marginRight: Spacing.sm},
  avatar: {width: 40, height: 40, borderRadius: BorderRadius.full, justifyContent: 'center', alignItems: 'center', flexShrink: 0},
  avatarText: {color: Colors.white, fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.bold},
  clientInfo: {flex: 1},
  jobTitle: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.bold, color: Colors.text},
  clientName: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 2},

  ratingRow: {alignItems: 'flex-end'},
  starsContainer: {flexDirection: 'row'},
  ratingText: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.bold, color: Colors.text, marginTop: 2},

  reviewBox: {backgroundColor: Colors.primaryLight, borderRadius: BorderRadius.md, padding: Spacing.md, marginBottom: Spacing.md, borderLeftWidth: 3, borderLeftColor: Colors.accentNavy},
  reviewText: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, fontStyle: 'italic', lineHeight: 20},

  skillsRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: Spacing.md},
  skillChip: {backgroundColor: '#eff6ff', paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full},
  skillChipText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: '#3b82f6', fontWeight: Typography.medium},

  metaRow: {flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md, borderTopWidth: 1, borderTopColor: Colors.gray200, paddingTop: Spacing.md},
  metaItem: {flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, flex: 1, minWidth: '40%'},
  metaTextCol: {flexShrink: 1},
  metaLabel: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted},
  metaValue: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.text},

  pagination: {flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, justifyContent: 'space-between', alignItems: 'center', marginTop: Spacing.lg},
  pageBtn: {minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: BorderRadius.lg, backgroundColor: Colors.white, borderWidth: 1, borderColor: Colors.gray300},
  pageBtnDisabled: {opacity: 0.5},
  pageBtnText: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.textSecondary},
  pageInfo: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary},
});

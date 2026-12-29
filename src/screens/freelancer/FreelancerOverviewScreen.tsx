import React, {useState, useEffect, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  useWindowDimensions,
  Platform,
  Animated,
  Alert,
} from 'react-native';
import BidIcon from '../../components/common/BidIcon';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {useAuthStore} from '../../store/authStore';
import {
  useProfileDetails,
  useGetFreelancerMembershipStatus,
  useGetFreelancerPlans,
} from '../../hooks/useProfile';
import axiosInstance from '../../api/axiosInstance';
import RecommendedJobCard, {RecommendedJob} from '../../components/common/RecommendedJobCard';
import ApplyNowModal, {ApplyJob} from '../../components/common/ApplyNowModal';
import {formatBudget} from '../../utils/currency';
import JobDetailsDrawer, {OverviewJob} from '../../components/common/JobDetailsDrawer';
import {SkeletonDashboard, SkeletonInlineJobs} from '../../components/common/SkeletonLoader';
import FreelancerDrawer from '../../components/common/FreelancerDrawer';
import {useNavigation} from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Feather';
import {useNotificationsUnreadCount} from '../../hooks/useNotifications';
import ScreenHeader from '../../components/common/ScreenHeader';

/* ─── Helpers ─────────────────────────────────────────────── */
const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();}
  return name.substring(0, 2).toUpperCase();
};

/* ─── Screen ──────────────────────────────────────────────── */
export default function FreelancerOverviewScreen() {
  const {width} = useWindowDimensions();
  const {user} = useAuthStore();
  const navigation = useNavigation<any>();
  const [drawerOpen, setDrawerOpen] = useState(false);

  /* Pull-to-refresh */
  const [refreshing, setRefreshing] = useState(false);

  /* Recommended jobs state */
  const [recommendedJobs, setRecommendedJobs] = useState<RecommendedJob[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [jobsError, setJobsError] = useState('');
  const [appliedJobIds, setAppliedJobIds] = useState<Set<string>>(new Set());

  /* Apply-now state */
  const [applyingJobId, setApplyingJobId] = useState<string | null>(null);
  const [modalJob, setModalJob] = useState<ApplyJob | null>(null);
  const [modalVisible, setModalVisible] = useState(false);

  /* Drawer details state */
  const [detailJob, setDetailJob] = useState<OverviewJob | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);

  // Animations
  const fadeAnim = React.useRef(new Animated.Value(0)).current;
  const slideAnim = React.useRef(new Animated.Value(30)).current;

  useEffect(() => {
    if (!jobsLoading && recommendedJobs.length > 0) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 500,
          useNativeDriver: true,
        }),
        Animated.spring(slideAnim, {
          toValue: 0,
          friction: 7,
          tension: 40,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [jobsLoading, recommendedJobs, fadeAnim, slideAnim]);

  /* Profile + membership hooks */
  const {
    data: profileData,
    isLoading: profileLoading,
    refetch: refetchProfile,
  } = useProfileDetails(user?.id || '');
  const {data: membershipData, refetch: refetchMembership} =
    useGetFreelancerMembershipStatus();
  const {data: plansData, refetch: refetchPlans} = useGetFreelancerPlans();

  /* Notifications unread count (polls every 15s) */
  const {data: unreadCount = 0} = useNotificationsUnreadCount(user?.id);

  const freelancer = profileData?.profile || {};
  const name = freelancer.name || user?.name || 'Freelancer';
  const bidsRemaining =
    membershipData?.bidsRemaining ??
    membershipData?.subscription?.bitsRemaining ??
    null;
  const isPlus =
    plansData?.subscription?.planKey === 'plus' &&
    plansData?.subscription?.isPlanActive;
  const planLabel = isPlus ? 'Plus' : 'Basic';

  /* ── Fetch recommended jobs ──────────────────────────────── */
  const fetchJobs = useCallback(async () => {
    try {
      setJobsLoading(true);
      setJobsError('');
      const [jobsRes, proposalsRes] = await Promise.all([
        axiosInstance.get('/api/jobs/browse?limit=4&page=1'),
        axiosInstance.get('/api/proposals?myProposals=true&limit=1000').catch(() => ({data: {proposals: []}}))
      ]);

      const appliedIds = new Set<string>((proposalsRes.data?.proposals || []).map((p: any) => p.jobId));
      setAppliedJobIds(appliedIds);

      const mapped: RecommendedJob[] = (jobsRes.data?.jobs || [])
        .slice(0, 4)
        .map((j: any) => ({
          id: j._id,
          title: j.title,
          // Website: formatBudget(j.budget, j.currency)
          budget: j.budget ? formatBudget(j.budget, j.currency) : 'Budget not specified',
          currency: j.currency,
          category: j.subCategory || j.category || j.experienceLevel || 'General',
          description: j.description || 'No description provided.',
          skills: j.skills || j.skillsRequired || [],
          hasApplied: appliedIds.has(j._id),
         }));
      setRecommendedJobs(mapped);
    } catch (err: any) {
      setRecommendedJobs([]);
      setJobsError(
        err?.status
          ? err?.message || 'Could not load recommended jobs.'
          : 'You appear to be offline. Pull down to try again.',
      );
    } finally {
      setJobsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  /* ── Pull-to-refresh ─────────────────────────────────────── */
  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([
      refetchProfile(),
      refetchMembership(),
      refetchPlans(),
      fetchJobs(),
    ]);
    setRefreshing(false);
  };

  /* ── Open job details drawer ────────────────────────────── */
  const handleCardPress = (job: RecommendedJob) => {
    const hasApplied = job.hasApplied || appliedJobIds.has(job.id);
    setDetailJob({
      id: job.id,
      title: job.title,
      budget: job.budget,
      currency: job.currency,
      category: job.category,
      description: job.description || 'No description provided.',
      skills: job.skills || [],
      hasApplied: hasApplied,
    });
    setDetailVisible(true);
  };

  /* ── Open apply modal from details drawer ───────────────── */
  const handleProceedApply = () => {
    if (!detailJob) return;
    if (detailJob.hasApplied || appliedJobIds.has(detailJob.id)) {
      Alert.alert('Already Applied', 'You have already submitted a proposal for this job.');
      return;
    }
    const targetJob = detailJob;
    setDetailVisible(false);
    setModalJob({id: targetJob.id, title: targetJob.title, budget: targetJob.budget, currency: targetJob.currency});
    setModalVisible(true);
  };

  /* ── Mark job as applied in local state ──────────────────── */
  const markApplied = (jobId: string) => {
    setAppliedJobIds(prev => {
      const next = new Set(prev);
      next.add(jobId);
      return next;
    });
    setRecommendedJobs(prev =>
      prev.map(j => (j.id === jobId ? {...j, hasApplied: true} : j)),
    );
    if (detailJob && detailJob.id === jobId) {
      setDetailJob(prev => prev ? {...prev, hasApplied: true} : null);
    }
    setApplyingJobId(null);
  };

  /* ── Layout ─────────────────────────────────────────────── */
  const isWide = width >= 600;
  // Recommended jobs: one column on phones, two side by side on tablets.
  const jobColumns = isWide ? 2 : 1;

  /* Home tab: the menu sits where other screens have the back arrow. */
  const menuButton = (
    <TouchableOpacity
      onPress={() => setDrawerOpen(true)}
      style={styles.headerIconBtn}
      testID="open-menu"
      accessibilityRole="button"
      accessibilityLabel="Open menu">
      <Icon name="menu" size={22} color={Colors.accentNavy} />
    </TouchableOpacity>
  );

  const bellButton = (
    <TouchableOpacity
      style={styles.headerIconBtn}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel="Notifications"
      onPress={() => navigation.navigate('Notifications')}>
      <Icon name="bell" size={20} color={Colors.accentNavy} />
      {unreadCount > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>
            {unreadCount > 99 ? '99+' : unreadCount}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );

  /* ── Skeleton loader screen ─────────────────────────────── */
  if (profileLoading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScreenHeader left={menuButton} right={bellButton} applyTopInset={false} />
        <ScrollView
          style={styles.container}
          contentContainerStyle={[{paddingBottom: 32}, isWide && styles.wideContent]}
          showsVerticalScrollIndicator={false}>
          <SkeletonDashboard />
        </ScrollView>
        <FreelancerDrawer visible={drawerOpen} onClose={() => setDrawerOpen(false)} />
      </SafeAreaView>
    );
  }

  /* ─────────────────────────────────────────────────────────── */
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScreenHeader left={menuButton} right={bellButton} applyTopInset={false} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, isWide && styles.wideContent]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.accent}
          />
        }>

        {/* ── Welcome row ── */}
        <View style={styles.header}>
          <View style={[styles.avatar, {backgroundColor: '#6366f1'}]}>
            <Text style={styles.avatarText}>{getInitials(name)}</Text>
          </View>
          <View style={styles.welcomeCol}>
            <Text style={styles.welcomeText} numberOfLines={1}>Welcome back</Text>
            <Text style={styles.nameText} numberOfLines={1}>{name}</Text>
          </View>
          <TouchableOpacity
            style={styles.findJobsBtn}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('FreelancerSearch')}>
            <Text style={styles.findJobsText}>Find Jobs</Text>
          </TouchableOpacity>
        </View>

        {/* ── Plan Badge ── */}
        <TouchableOpacity
          style={[styles.planBadge, isPlus ? styles.planBadgePlus : styles.planBadgeBasic]}
          onPress={() => navigation.navigate('FreelancerPlans')}>
          <Icon name={isPlus ? 'star' : 'zap'} size={16} color={Colors.accentNavy} />
          <Text style={styles.planText} numberOfLines={1}>{planLabel} Plan</Text>
          {!isPlus && (
            <Text style={styles.planUpgrade}>Upgrade to Plus →</Text>
          )}
          {isPlus && (
            <Text style={[styles.planUpgrade, {color: '#16a34a'}]}>Active</Text>
          )}
        </TouchableOpacity>


        {/* ── Bids Widget ── */}
        <View style={styles.bidsCard}>
          <View style={styles.bidsRow}>
            <View style={styles.bidsIconWrap}>
              <BidIcon size={24} color={Colors.accent} />
            </View>
            <View style={styles.bidsInfo}>
              <Text style={styles.bidsLabel}>BIDS BALANCE</Text>
              <Text style={styles.bidsValue}>
                {bidsRemaining != null ? bidsRemaining : '—'}
                <Text style={styles.bidsSub}> Bids remaining</Text>
              </Text>
              {bidsRemaining != null && bidsRemaining <= 5 && bidsRemaining > 0 && (
                <Text style={styles.bidsWarn}>Running low on bids</Text>
              )}
              {bidsRemaining === 0 && (
                <Text style={styles.bidsEmpty}>
                  No bids left. Buy more to keep bidding.
                </Text>
              )}
            </View>
          </View>
          <View style={styles.bidsFooter}>
            <Text style={styles.bidsFooterText}>1 Bid = 1 proposal submission</Text>
            <TouchableOpacity
                style={styles.bidsBtn}
                onPress={() => navigation.navigate('FreelancerMembership')}>
              <Text style={styles.bidsBtnText}>
                {bidsRemaining === 0 ? 'Get More Bids →' : 'Manage Bids →'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Active Contracts ── */}
        <Text style={styles.sectionTitleNavy}>Active contracts</Text>
        <TouchableOpacity
          style={styles.infoCard}
          activeOpacity={0.8}
          accessibilityRole="button"
          onPress={() => navigation.navigate('FreelancerHome', {screen: 'Current'})}>
          <Icon name="briefcase" size={30} color={Colors.accentNavy} style={styles.infoIcon} />
          <Text style={styles.infoTitle}>See your current jobs</Text>
          <Text style={styles.infoText}>
            Milestones, messages and payments for the work you have taken on.
          </Text>
        </TouchableOpacity>

        {/* ── Recommended Jobs ── */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitleOrange}>Jobs recommended for you</Text>
        </View>

        {jobsLoading ? (
          <SkeletonInlineJobs count={3} />
        ) : jobsError ? (
          <View style={styles.emptyCard}>
            <Icon name="alert-triangle" size={36} color={Colors.gray400} style={styles.emptyIcon} />
            <Text style={styles.emptyTitle}>Couldn't load recommended jobs</Text>
            <Text style={styles.emptySub}>{jobsError}</Text>
          </View>
        ) : recommendedJobs.length === 0 ? (
          <View style={styles.emptyCard}>
            <Icon name="search" size={36} color={Colors.gray400} style={styles.emptyIcon} />
            <Text style={styles.emptyTitle}>No recommended jobs right now</Text>
            <Text style={styles.emptySub}>
              Browse all available jobs to find your next project.
            </Text>
          </View>
        ) : (
          <Animated.View style={{opacity: fadeAnim, transform: [{translateY: slideAnim}]}}>
            <View style={jobColumns > 1 && styles.jobsGrid}>
              {recommendedJobs.map(job => (
                <RecommendedJobCard
                  key={job.id}
                  job={job}
                  onApply={handleCardPress}
                  isApplying={applyingJobId === job.id}
                  style={jobColumns > 1 && styles.jobsGridItem}
                />
              ))}
            </View>
            <TouchableOpacity
              style={styles.findMoreJobsBtn}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('FreelancerSearch')}>
              <Text style={styles.findMoreJobsText}>Find More Jobs</Text>
            </TouchableOpacity>
          </Animated.View>
        )}

        <View style={{height: 24}} />
      </ScrollView>

      {/* ── Job Details Bottom Sheet Drawer ── */}
      <JobDetailsDrawer
        visible={detailVisible}
        job={detailJob}
        onClose={() => {
          setDetailVisible(false);
          setDetailJob(null);
        }}
        onApply={handleProceedApply}
      />

      {/* ── Apply Now Bottom Sheet Modal ── */}
      <ApplyNowModal
        visible={modalVisible}
        job={modalJob}
        onClose={() => {
          setModalVisible(false);
          setModalJob(null);
        }}
        onSuccess={jobId => {
          setModalVisible(false);
          setModalJob(null);
          markApplied(jobId);
        }}
      />
      <FreelancerDrawer visible={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </SafeAreaView>
  );
}

/* ─── Styles ──────────────────────────────────────────────── */
const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.primaryLight},
  scroll: {flex: 1},
  scrollContent: {padding: Spacing.lg},
  wideContent: {width: '100%', maxWidth: 720, alignSelf: 'center'},
  headerIconBtn: {width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center'},
  jobsGrid: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between'},
  jobsGridItem: {width: '49%'},

  /* ─── NAVY + ORANGE PALETTE ───────────────────────────────
     Navy  #1B365D → section titles, name, labels, borders
     Orange #FF6B35 → buttons, budget, action highlights
  ─────────────────────────────────────────────────────────── */

  /* Header */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: BorderRadius.full,
    justifyContent: 'center',
    alignItems: 'center',
  },
  welcomeCol: {flex: 1, minWidth: 0},
  avatarText: {color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.bold, fontSize: Typography.md},
  welcomeText: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary},
  nameText: {fontFamily: Fonts.family, fontSize: Typography.md, fontWeight: Typography.bold, color: '#1B365D'},

  findJobsBtn: {
    backgroundColor: Colors.accent,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BorderRadius.lg,
    ...Shadows.sm,
  },
  findJobsText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: 11,
    fontWeight: Typography.bold,
  },
  badge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: '#dc2626',
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: 9,
    fontWeight: Typography.bold,
  },

  /* Plan Badge */
  planBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    gap: Spacing.sm,
    borderWidth: 1,
    minHeight: 48,
    flexWrap: 'wrap',
  },
  planBadgeBasic: {backgroundColor: '#EEF2FF', borderColor: '#C8D3E8'},
  planBadgePlus: {backgroundColor: '#fff7ed', borderColor: '#fed7aa'},
  planText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: '#1B365D',
    flex: 1,
    minWidth: 80,
  },
  planUpgrade: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.accent,
  },

  /* Bids Card */
  bidsCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    ...Shadows.sm,
  },
  bidsRow: {flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.md},
  bidsIconWrap: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.lg,
    backgroundColor: '#fef3c7',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  bidsInfo: {flex: 1},
  bidsLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: '#1B365D',
    fontWeight: Typography.semibold,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  bidsValue: {
    fontFamily: Fonts.family,
    fontSize: Typography['2xl'],
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  bidsSub: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.regular,
    color: Colors.textSecondary,
  },
  bidsWarn: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: '#f97316',
    fontWeight: Typography.semibold,
    marginTop: 2,
  },
  bidsEmpty: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.error,
    fontWeight: Typography.semibold,
    marginTop: 2,
  },
  bidsFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#EEF2FF',
    paddingTop: Spacing.sm,
  },
  bidsFooterText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: '#1B365D', fontWeight: Typography.medium, flexShrink: 1},
  bidsBtn: {
    backgroundColor: Colors.accentNavy,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: BorderRadius.lg,
  },
  bidsBtnText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
  },

  /* Section */
  sectionTitleNavy: {
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: '#1B365D',
    marginBottom: Spacing.md,
    borderLeftWidth: 3,
    borderLeftColor: Colors.accentNavy,
    paddingLeft: Spacing.sm,
  },
  sectionTitleOrange: {
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: '#1B365D',
    marginBottom: Spacing.md,
    borderLeftWidth: 3,
    borderLeftColor: Colors.accent,
    paddingLeft: Spacing.sm,
  },
  sectionHeader: {marginTop: Spacing.lg},

  /* Info / Pro Tip Card */
  infoCard: {
    backgroundColor: '#EEF2FF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    alignItems: 'center',
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: '#C8D3E8',
  },
  infoIcon: {marginBottom: Spacing.sm},
  infoTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: '#1B365D',
    marginBottom: 4,
  },
  infoText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: '#475569',
    textAlign: 'center',
  },



  findMoreJobsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#1B365D',
    borderRadius: BorderRadius.lg,
    paddingVertical: 12,
    minHeight: 44,
    marginTop: Spacing.xs,
    marginBottom: Spacing.md,
    backgroundColor: 'transparent',
  },
  findMoreJobsText: {
    color: '#1B365D',
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
  },

  /* Empty State */
  emptyCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.gray200,
    ...Shadows.sm,
  },
  emptyIcon: {marginBottom: Spacing.md},
  emptyTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.semibold,
    color: Colors.text,
    marginBottom: 4,
  },
  emptySub: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});

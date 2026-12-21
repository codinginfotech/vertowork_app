import React, {useState, useCallback, useEffect, useRef} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  Modal,
  ScrollView,
  ActivityIndicator,
  Alert,
  RefreshControl,
  useWindowDimensions,
} from 'react-native';
import {SafeAreaView, useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import {useRoute} from '@react-navigation/native';
import {useQuery, useMutation, useQueryClient} from '@tanstack/react-query';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {browseJobs, getSavedJobsWeb, toggleSaveJobWeb} from '../../api/profileApi';
import JobDetailsDrawer, {OverviewJob} from '../../components/common/JobDetailsDrawer';
import ApplyNowModal, {ApplyJob} from '../../components/common/ApplyNowModal';
import {formatBudget} from '../../utils/currency';
import {SkeletonInlineJobs} from '../../components/common/SkeletonLoader';
import axiosInstance from '../../api/axiosInstance';
import ScreenHeader from '../../components/common/ScreenHeader';
import {getPrivacyAwareName} from '../../utils/chatUtils';
import { apiErrorMessage } from '../../utils/errors';

// ── Categories & Filter Options (aligns with web project) ──────────────────
const CATEGORIES = [
  'Development & IT',
  'Design & Creative',
  'Sales & Marketing',
  'Writing & Translation',
  'Finance & Accounting',
  'Business & Consulting',
  'Engineering & Architecture',
  'Education & Training',
  'Legal',
  'Data & Analytics',
  'Music & Audio',
  'Video & Animation',
  'Customer Service',
  'Health & Wellness',
  'Gaming',
  'Blockchain & Crypto',
  'Other',
];

const EXPERIENCE_LEVELS = [
  {id: 'entry', label: 'Entry Level'},
  {id: 'intermediate', label: 'Intermediate'},
  {id: 'expert', label: 'Expert'},
];

const DURATIONS = [
  {id: 'full-time', label: 'Full-time'},
  {id: 'part-time', label: 'Part-time'},
  {id: 'contract', label: 'Contract'},
];

const SORT_OPTIONS = [
  {id: 'recent', label: 'Newest First'},
  {id: 'relevance', label: 'Most Relevant'},
  {id: 'budget_asc', label: 'Price: Low to High'},
  {id: 'budget_desc', label: 'Price: High to Low'},
];

export default function FreelancerSearchScreen() {
  const route = useRoute<any>();
  const {width} = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isWide = width >= 600;
  // Job cards: one column on phones, two on tablets.
  const numColumns = isWide ? 2 : 1;
  const queryClient = useQueryClient();
  // Notifications / agency proposals open a specific job: FreelancerSearch {jobId}.
  const deepLinkJobId: string | undefined = route.params?.jobId;
  const openedJobIdRef = useRef<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Search & Filter State
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [subCategory, setSubCategory] = useState<string | null>(null); // experience level
  const [projectDuration, setProjectDuration] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState('recent');
  const [page, setPage] = useState(1);

  // Modal selector state
  const [activePicker, setActivePicker] = useState<'category' | 'experience' | 'duration' | 'sort' | null>(null);

  // Drawer & Apply modal states
  const [selectedJob, setSelectedJob] = useState<OverviewJob | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [applyJob, setApplyJob] = useState<ApplyJob | null>(null);
  const [applyVisible, setApplyVisible] = useState(false);

  // ── Queries ───────────────────────────────────────────────────────────────
  const {data, isLoading, isFetching, isError, error, refetch} = useQuery({
    queryKey: ['browseJobs', {search, category, subCategory, projectDuration, sortBy, page}],
    queryFn: () => browseJobs({
      search,
      category: category || undefined,
      subCategory: subCategory || undefined,
      projectDuration: projectDuration || undefined,
      sortBy,
      page,
      limit: 10
    }),
  });

  const {data: proposalsData} = useQuery({
    queryKey: ['myProposals'],
    queryFn: () => axiosInstance.get('/api/proposals?myProposals=true&limit=1000').then(res => res.data),
  });

  const appliedJobIds = React.useMemo(() => {
    return new Set<string>((proposalsData?.proposals || []).map((p: any) => p.jobId));
  }, [proposalsData]);

  const {data: savedData} = useQuery({
    queryKey: ['savedJobsWeb'],
    queryFn: getSavedJobsWeb,
  });

  const savedJobIds = React.useMemo(() => {
    return new Set<string>(savedData?.savedJobIds || []);
  }, [savedData]);

  // ── Mutations ─────────────────────────────────────────────────────────────
  const toggleSaveMutation = useMutation({
    mutationFn: toggleSaveJobWeb,
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: ['savedJobsWeb']});
    },
    onError: (err: any) => {
      Alert.alert('Could not save job', apiErrorMessage(err, 'Please check your connection and try again.'));
    },
  });

  // ── Handlers ──────────────────────────────────────────────────────────────
  const handleSearchSubmit = () => {
    setSearch(searchInput);
    setPage(1);
  };

  const clearFilters = () => {
    setCategory(null);
    setSubCategory(null);
    setProjectDuration(null);
    setSortBy('recent');
    setPage(1);
  };

  const handleToggleSave = (jobId: string) => {
    // A second tap while the first is in flight would toggle it straight back.
    if (toggleSaveMutation.isPending) return;
    toggleSaveMutation.mutate(jobId);
  };

  const handleCardPress = (item: any) => {
    const isSaved = savedJobIds.has(item._id);
    const hasApplied = item.hasApplied || appliedJobIds.has(item._id);
    setSelectedJob({
      id: item._id,
      title: item.title,
      budget: item.budget ? formatBudget(item.budget, item.currency) : 'Not specified',
      currency: item.currency,
      category: item.category || 'General',
      description: item.description || 'No description provided.',
      skills: item.skills || item.skillsRequired || [],
      hasApplied: hasApplied,
    });
    setDetailVisible(true);
  };

  const handleProceedApply = () => {
    if (!selectedJob) return;
    if (selectedJob.hasApplied || appliedJobIds.has(selectedJob.id)) {
      Alert.alert('Already Applied', 'You have already submitted a proposal for this job.');
      return;
    }
    setDetailVisible(false);
    setApplyJob({
      id: selectedJob.id,
      title: selectedJob.title,
      budget: selectedJob.budget,
      currency: selectedJob.currency,
    });
    setApplyVisible(true);
  };

  // Open the job a notification points at (once per jobId).
  useEffect(() => {
    if (!deepLinkJobId || openedJobIdRef.current === deepLinkJobId) return;
    openedJobIdRef.current = deepLinkJobId;
    axiosInstance
      .get(`/api/jobs/${encodeURIComponent(deepLinkJobId)}`)
      .then(res => {
        const job = res.data?.job;
        if (!job) throw {status: 404};
        handleCardPress({...job, _id: job._id ?? job.id ?? deepLinkJobId});
      })
      .catch((err: any) => {
        if (err?.status === 404) {
          Alert.alert('Job unavailable', 'This job is no longer available. It may have been closed or removed.');
        } else {
          Alert.alert("Couldn't open the job", apiErrorMessage(err, 'This job could not be loaded. Please try again.'));
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepLinkJobId]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        refetch(),
        queryClient.invalidateQueries({queryKey: ['myProposals']}),
        queryClient.invalidateQueries({queryKey: ['savedJobsWeb']}),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const markJobAppliedInList = (jobId: string) => {
    // React Query refetch will naturally update the list or we can invalidate queries
    queryClient.invalidateQueries({queryKey: ['browseJobs']});
    queryClient.invalidateQueries({queryKey: ['myProposals']});
    if (selectedJob && selectedJob.id === jobId) {
      setSelectedJob(prev => prev ? {...prev, hasApplied: true} : null);
    }
  };

  // ── Renders ───────────────────────────────────────────────────────────────
  const renderJobCard = ({item}: {item: any}) => {
    const isSaved = savedJobIds.has(item._id);
    const budget = item.budget ? formatBudget(item.budget, item.currency) : 'Not specified';
    // Freelancers see client initials only.
    const clientName = item.clientInfo?.name ? getPrivacyAwareName({name: item.clientInfo.name, role: 'client'}, 'freelancer') : 'Anonymous';
    const clientRating = item.clientInfo?.rating ?? 0;
    
    // Convert first/last name to initials
    const initials = clientName
      .split(/\s+/)
      .map((n: string) => n[0]?.toUpperCase())
      .filter(Boolean)
      .slice(0, 2)
      .join('') || '??';

    return (
      <TouchableOpacity
        style={[styles.card, numColumns > 1 && styles.cardInGrid]}
        activeOpacity={0.9}
        onPress={() => handleCardPress(item)}>
        <View style={styles.cardHeader}>
          <View style={styles.clientRow}>
            <View style={styles.clientAvatar}>
              <Text style={styles.clientAvatarText}>{initials}</Text>
            </View>
            <View style={styles.clientText}>
              <Text style={styles.clientName} numberOfLines={1}>{clientName}</Text>
              {clientRating > 0 && (
                <View style={styles.ratingRow}>
                  <Icon name="star" size={10} color="#eab308" />
                  <Text style={styles.ratingText}>{clientRating.toFixed(1)}</Text>
                </View>
              )}
            </View>
          </View>
          <TouchableOpacity
            style={styles.bookmarkBtn}
            onPress={() => handleToggleSave(item._id)}
            accessibilityRole="button"
            accessibilityLabel={isSaved ? 'Unsave job' : 'Save job'}
            disabled={toggleSaveMutation.isPending}>
            <Icon
              name={isSaved ? 'bookmark' : 'bookmark'}
              size={18}
              color={isSaved ? Colors.accent : Colors.textMuted}
              style={isSaved && styles.bookmarkIconActive}
            />
          </TouchableOpacity>
        </View>

        <Text style={styles.jobTitle}>{item.title}</Text>
        <Text style={styles.jobDesc} numberOfLines={2}>{item.description}</Text>

        <View style={styles.budgetDurationRow}>
          <View style={styles.budgetCol}>
            <Text style={styles.label}>BUDGET</Text>
            <Text style={styles.budget}>{budget}</Text>
          </View>
          <View style={{alignItems: 'flex-end', flexShrink: 1}}>
            <Text style={styles.label}>POSTED</Text>
            <Text style={styles.postedText}>{item.timePosted || 'Recent'}</Text>
          </View>
        </View>

        <View style={styles.tagRow}>
          {item.category && (
            <View style={styles.tag}>
              <Text style={styles.tagText}>{item.category}</Text>
            </View>
          )}
          {item.subCategory && (
            <View style={[styles.tag, {backgroundColor: '#f0fdf4'}]}>
              <Text style={[styles.tagText, {color: '#16a34a'}]}>{item.subCategory}</Text>
            </View>
          )}
          {item.projectDuration && (
            <View style={[styles.tag, {backgroundColor: '#eff6ff'}]}>
              <Text style={[styles.tagText, {color: '#1d4ed8'}]}>{item.projectDuration}</Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  console.log('[FreelancerSearchScreen] browseJobs Query State - isLoading:', isLoading, 'isFetching:', isFetching, 'jobsCount:', data?.jobs?.length, 'error:', data ? null : 'no data');
  console.log('[FreelancerSearchScreen] savedJobs Query State - savedData:', savedData ? 'loaded' : 'loading/error');

  const jobsList = data?.jobs || [];
  const pagination = data?.pagination || {page: 1, pages: 1, total: 0, hasNext: false, hasPrev: false};

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScreenHeader title="Find Jobs" applyTopInset={false} />

      {/* Search bar */}
      <View style={styles.header}>
        <View style={[styles.searchBox, isWide && styles.wideContent]}>
          <Icon name="search" size={16} color={Colors.textMuted} style={styles.searchIcon} />
          <TextInput
            placeholder="Search projects..."
            placeholderTextColor={Colors.textMuted}
            value={searchInput}
            onChangeText={setSearchInput}
            onSubmitEditing={handleSearchSubmit}
            returnKeyType="search"
            style={styles.searchInput}
          />
          {searchInput.length > 0 && (
            <TouchableOpacity
              onPress={() => {setSearchInput(''); setSearch(''); setPage(1);}}
              style={styles.clearSearchBtn}
              accessibilityRole="button"
              accessibilityLabel="Clear search">
              <Icon name="x" size={16} color={Colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Filter Chips Bar */}
      <View style={styles.filterBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
          {/* Category Chip */}
          <TouchableOpacity
            style={[styles.chip, category != null && styles.chipActive]}
            onPress={() => setActivePicker('category')}>
            <Text style={[styles.chipText, category != null && styles.chipTextActive]}>
              {category ? `Cat: ${category}` : 'Category'}
            </Text>
            <Icon name="chevron-down" size={12} color={category ? Colors.accent : Colors.textMuted} />
          </TouchableOpacity>

          {/* Experience level chip */}
          <TouchableOpacity
            style={[styles.chip, subCategory != null && styles.chipActive]}
            onPress={() => setActivePicker('experience')}>
            <Text style={[styles.chipText, subCategory != null && styles.chipTextActive]}>
              {subCategory ? `Exp: ${EXPERIENCE_LEVELS.find(e => e.id === subCategory)?.label}` : 'Experience'}
            </Text>
            <Icon name="chevron-down" size={12} color={subCategory ? Colors.accent : Colors.textMuted} />
          </TouchableOpacity>

          {/* Duration chip */}
          <TouchableOpacity
            style={[styles.chip, projectDuration != null && styles.chipActive]}
            onPress={() => setActivePicker('duration')}>
            <Text style={[styles.chipText, projectDuration != null && styles.chipTextActive]}>
              {projectDuration
                ? `Duration: ${DURATIONS.find(d => d.id === projectDuration)?.label ?? projectDuration}`
                : 'Duration'}
            </Text>
            <Icon name="chevron-down" size={12} color={projectDuration ? Colors.accent : Colors.textMuted} />
          </TouchableOpacity>

          {/* Sort chip */}
          <TouchableOpacity
            style={[styles.chip, sortBy !== 'recent' && styles.chipActive]}
            onPress={() => setActivePicker('sort')}>
            <Text style={[styles.chipText, sortBy !== 'recent' && styles.chipTextActive]}>
              Sort: {SORT_OPTIONS.find(s => s.id === sortBy)?.label}
            </Text>
            <Icon name="chevron-down" size={12} color={sortBy !== 'recent' ? Colors.accent : Colors.textMuted} />
          </TouchableOpacity>

          {/* Clear active filters */}
          {(category || subCategory || projectDuration || sortBy !== 'recent') && (
            <TouchableOpacity style={styles.clearFiltersBtn} onPress={clearFilters}>
              <Text style={styles.clearFiltersText}>Clear</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </View>

      {/* Main List */}
      {isLoading ? (
        <View style={[{flex: 1, padding: Spacing.lg}, isWide && styles.wideContent]}>
          <SkeletonInlineJobs count={3} />
        </View>
      ) : isError && jobsList.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Icon name="alert-triangle" size={40} color={Colors.gray400} style={styles.emptyIcon} />
          <Text style={styles.emptyTitle}>Couldn't load projects</Text>
          <Text style={styles.emptySub}>
            {(error as any)?.status
              ? (error as any)?.message || 'Something went wrong. Please try again.'
              : 'You appear to be offline. Check your connection and try again.'}
          </Text>
          <TouchableOpacity style={styles.emptyResetBtn} onPress={() => refetch()}>
            <Text style={styles.emptyResetBtnText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : jobsList.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Icon name="search" size={40} color={Colors.gray400} style={styles.emptyIcon} />
          <Text style={styles.emptyTitle}>No projects found</Text>
          <Text style={styles.emptySub}>Try broadening your keywords or clearing the active filters.</Text>
          {(category || subCategory || projectDuration || sortBy !== 'recent' || search !== '') && (
            <TouchableOpacity
              style={styles.emptyResetBtn}
              onPress={() => {
                clearFilters();
                setSearchInput('');
                setSearch('');
              }}>
              <Text style={styles.emptyResetBtnText}>Reset All</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={jobsList}
          keyExtractor={item => item._id}
          renderItem={renderJobCard}
          key={numColumns}
          numColumns={numColumns}
          columnWrapperStyle={numColumns > 1 ? styles.gridRow : undefined}
          contentContainerStyle={[styles.listContent, isWide && styles.wideContent]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accent} />
          }
          ListFooterComponent={
            <View style={styles.paginationRow}>
              <TouchableOpacity
                style={[styles.pageBtn, !pagination.hasPrev && styles.pageBtnDisabled]}
                disabled={!pagination.hasPrev || isFetching}
                onPress={() => setPage(prev => Math.max(1, prev - 1))}>
                <Icon name="chevron-left" size={16} color={pagination.hasPrev ? '#1B365D' : Colors.textMuted} />
                <Text style={[styles.pageBtnText, !pagination.hasPrev && {color: Colors.textMuted}]}>Prev</Text>
              </TouchableOpacity>
              
              <Text style={styles.pageIndicator}>
                Page {pagination.page} of {pagination.pages || 1}
              </Text>

              <TouchableOpacity
                style={[styles.pageBtn, !pagination.hasNext && styles.pageBtnDisabled]}
                disabled={!pagination.hasNext || isFetching}
                onPress={() => setPage(prev => prev + 1)}>
                <Text style={[styles.pageBtnText, !pagination.hasNext && {color: Colors.textMuted}]}>Next</Text>
                <Icon name="chevron-right" size={16} color={pagination.hasNext ? '#1B365D' : Colors.textMuted} />
              </TouchableOpacity>
            </View>
          }
        />
      )}

      {/* Picker Modal overlay */}
      <Modal visible={activePicker != null} transparent animationType="fade" onRequestClose={() => setActivePicker(null)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setActivePicker(null)}>
          <View style={[styles.pickerCard, {paddingBottom: 24 + insets.bottom}]}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>
                {activePicker === 'category' && 'Select Category'}
                {activePicker === 'experience' && 'Select Experience Level'}
                {activePicker === 'duration' && 'Select Project Duration'}
                {activePicker === 'sort' && 'Sort By'}
              </Text>
              <TouchableOpacity
                onPress={() => setActivePicker(null)}
                style={styles.pickerCloseBtn}
                accessibilityRole="button"
                accessibilityLabel="Close">
                <Icon name="x" size={18} color={Colors.text} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.pickerScroll} showsVerticalScrollIndicator={false}>
              {/* Category picker list */}
              {activePicker === 'category' && (
                <>
                  <TouchableOpacity
                    style={[styles.pickerItem, category === null && styles.pickerItemActive]}
                    onPress={() => {setCategory(null); setPage(1); setActivePicker(null);}}>
                    <Text style={[styles.pickerItemText, category === null && styles.pickerItemTextActive]}>
                      All Categories
                    </Text>
                  </TouchableOpacity>
                  {CATEGORIES.map(cat => (
                    <TouchableOpacity
                      key={cat}
                      style={[styles.pickerItem, category === cat && styles.pickerItemActive]}
                      onPress={() => {setCategory(cat); setPage(1); setActivePicker(null);}}>
                      <Text style={[styles.pickerItemText, category === cat && styles.pickerItemTextActive]}>
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </>
              )}

              {/* Experience level picker */}
              {activePicker === 'experience' && (
                <>
                  <TouchableOpacity
                    style={[styles.pickerItem, subCategory === null && styles.pickerItemActive]}
                    onPress={() => {setSubCategory(null); setPage(1); setActivePicker(null);}}>
                    <Text style={[styles.pickerItemText, subCategory === null && styles.pickerItemTextActive]}>
                      All Levels
                    </Text>
                  </TouchableOpacity>
                  {EXPERIENCE_LEVELS.map(exp => (
                    <TouchableOpacity
                      key={exp.id}
                      style={[styles.pickerItem, subCategory === exp.id && styles.pickerItemActive]}
                      onPress={() => {setSubCategory(exp.id); setPage(1); setActivePicker(null);}}>
                      <Text style={[styles.pickerItemText, subCategory === exp.id && styles.pickerItemTextActive]}>
                        {exp.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </>
              )}

              {/* Project duration picker */}
              {activePicker === 'duration' && (
                <>
                  <TouchableOpacity
                    style={[styles.pickerItem, projectDuration === null && styles.pickerItemActive]}
                    onPress={() => {setProjectDuration(null); setPage(1); setActivePicker(null);}}>
                    <Text style={[styles.pickerItemText, projectDuration === null && styles.pickerItemTextActive]}>
                      All Durations
                    </Text>
                  </TouchableOpacity>
                  {DURATIONS.map(dur => (
                    <TouchableOpacity
                      key={dur.id}
                      style={[styles.pickerItem, projectDuration === dur.id && styles.pickerItemActive]}
                      onPress={() => {setProjectDuration(dur.id); setPage(1); setActivePicker(null);}}>
                      <Text style={[styles.pickerItemText, projectDuration === dur.id && styles.pickerItemTextActive]}>
                        {dur.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </>
              )}

              {/* Sort selector picker */}
              {activePicker === 'sort' &&
                SORT_OPTIONS.map(opt => (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.pickerItem, sortBy === opt.id && styles.pickerItemActive]}
                    onPress={() => {setSortBy(opt.id); setPage(1); setActivePicker(null);}}>
                    <Text style={[styles.pickerItemText, sortBy === opt.id && styles.pickerItemTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Details drawer overlay */}
      <JobDetailsDrawer
        visible={detailVisible}
        job={selectedJob}
        onClose={() => {setDetailVisible(false); setSelectedJob(null);}}
        onApply={handleProceedApply}
      />

      {/* Apply proposal modal */}
      <ApplyNowModal
        visible={applyVisible}
        job={applyJob}
        onClose={() => {setApplyVisible(false); setApplyJob(null);}}
        onSuccess={(jobId) => {
          setApplyVisible(false);
          setApplyJob(null);
          markJobAppliedInList(jobId);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.primaryLight},
  header: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
  },
  wideContent: {width: '100%', maxWidth: 720, alignSelf: 'center'},
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderRadius: BorderRadius.lg,
    paddingLeft: Spacing.md,
    paddingRight: Spacing.xs,
    minHeight: 44,
  },
  searchIcon: {marginRight: 8},
  searchInput: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    padding: 0,
  },
  clearSearchBtn: {width: 40, height: 40, justifyContent: 'center', alignItems: 'center'},

  filterBar: {
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
    paddingVertical: 8,
  },
  filterScroll: {paddingHorizontal: Spacing.md, gap: 8},
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: BorderRadius.full,
    paddingHorizontal: 12,
    paddingVertical: 6,
    minHeight: 44,
    gap: 4,
    marginRight: 6,
  },
  chipActive: {
    backgroundColor: '#fff7ed',
    borderColor: '#fed7aa',
  },
  chipText: {
    fontFamily: Fonts.family,
    fontSize: 12,
    fontWeight: Typography.medium,
    color: Colors.textSecondary,
  },
  chipTextActive: {
    color: Colors.accent,
    fontFamily: Fonts.family,
    fontWeight: Typography.semibold,
  },
  clearFiltersBtn: {
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    borderRadius: BorderRadius.full,
  },
  clearFiltersText: {
    fontFamily: Fonts.family,
    fontSize: 12,
    color: Colors.accentNavy,
    fontWeight: Typography.semibold,
  },

  listContent: {padding: Spacing.md, gap: Spacing.md, paddingBottom: 40},

  card: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.gray200,
    ...Shadows.sm,
  },
  cardInGrid: {flex: 1, maxWidth: '49%'},
  gridRow: {gap: Spacing.md},
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  clientRow: {flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1},
  clientText: {flex: 1, minWidth: 0},
  clientAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#e2e8f0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  clientAvatarText: {fontFamily: Fonts.family, fontSize: 11, fontWeight: Typography.bold, color: '#475569'},
  clientName: {fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.semibold, color: '#475569'},
  ratingRow: {flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 1},
  ratingText: {fontFamily: Fonts.family, fontSize: 10, fontWeight: Typography.bold, color: '#eab308'},
  bookmarkBtn: {width: 44, height: 44, justifyContent: 'center', alignItems: 'center', marginRight: -10},
  bookmarkIconActive: {color: Colors.accent},

  jobTitle: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.bold, color: Colors.accentNavy, marginBottom: 4},
  jobDesc: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, lineHeight: 18, marginBottom: Spacing.md},

  budgetDurationRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  budgetCol: {flexShrink: 1},
  label: {fontFamily: Fonts.family, fontSize: 8, fontWeight: Typography.bold, color: Colors.accentNavy, letterSpacing: 0.5, marginBottom: 2},
  budget: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.bold, color: Colors.accent},
  postedText: {fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.semibold, color: '#475569'},

  tagRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  tag: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.md,
  },
  tagText: {fontFamily: Fonts.family, fontSize: 10, fontWeight: Typography.semibold, color: Colors.textSecondary},

  // Pagination
  paginationRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.xs,
  },
  pageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 44,
    gap: 4,
    ...Shadows.sm,
  },
  pageBtnDisabled: {
    opacity: 0.5,
    backgroundColor: '#f8fafc',
  },
  pageBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: '#1B365D',
  },
  pageIndicator: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.textSecondary,
  },

  // Empty state
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  emptyIcon: {marginBottom: Spacing.md},
  emptyTitle: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.bold, color: Colors.text, marginBottom: 4},
  emptySub: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, textAlign: 'center', marginBottom: Spacing.lg},
  emptyResetBtn: {
    backgroundColor: Colors.accentNavy,
    paddingHorizontal: 20,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: BorderRadius.lg,
  },
  emptyResetBtnText: {color: Colors.white, fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold},

  // Modal Selector Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'flex-end',
  },
  pickerCard: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '60%',
    paddingBottom: 24,
    // Full width on phones; a centred sheet on tablets.
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  pickerCloseBtn: {width: 44, height: 44, justifyContent: 'center', alignItems: 'center', marginRight: -12},
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
  },
  pickerTitle: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.bold, color: '#1B365D', flex: 1},
  pickerScroll: {padding: Spacing.md},
  pickerItem: {
    paddingVertical: 14,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.lg,
  },
  pickerItemActive: {backgroundColor: '#EEF2FF'},
  pickerItemText: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.text},
  pickerItemTextActive: {color: Colors.accentNavy, fontFamily: Fonts.family, fontWeight: Typography.bold},
});

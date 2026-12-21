import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  RefreshControl,
  ActivityIndicator,
  Modal,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import ClientHeader from '../../components/common/ClientHeader';
import AgencyResults from '../../components/agency/AgencyResults';
import { useGetAllFreelancerProfiles, useGetSavedFreelancers, useSaveFreelancer } from '../../hooks/useProfile';
import { useNavigation } from '@react-navigation/native';
import { SkeletonTalentList } from '../../components/common/SkeletonLoader';
import { centeredContent, useResponsiveLayout } from './responsiveLayout';
import { apiErrorMessage } from '../../utils/errors';

export default function ClientFindTalentScreen() {
  const navigation = useNavigation<any>();
  const { columns } = useResponsiveLayout();
  const numColumns = Math.min(columns(320), 2);
  const [search, setSearch] = useState('');
  // Find Talent → Freelancers | Agencies, as on the website.
  const [tab, setTab] = useState<'freelancers' | 'agencies'>('freelancers');
  const [agencySearch, setAgencySearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setAgencySearch(search.trim()), 400);
    return () => clearTimeout(t);
  }, [search]);
  const [minRate, setMinRate] = useState('');
  const [maxRate, setMaxRate] = useState('');
  const [location, setLocation] = useState('');
  const [skills, setSkills] = useState('');
  const [showFilterModal, setShowFilterModal] = useState(false);

  // Filters to send to API
  const [appliedFilters, setAppliedFilters] = useState({
    search: '',
    minRate: undefined as number | undefined,
    maxRate: undefined as number | undefined,
    location: '',
    skills: [] as string[],
  });

  const { data, isLoading, refetch, isFetching } = useGetAllFreelancerProfiles({
    search: appliedFilters.search || undefined,
    minRate: appliedFilters.minRate,
    maxRate: appliedFilters.maxRate,
    location: appliedFilters.location || undefined,
    skills: appliedFilters.skills.length > 0 ? appliedFilters.skills : undefined,
  });

  // Debounce search input for real-time search on typing
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      setAppliedFilters(prev => {
        if (prev.search === search) return prev;
        return {
          ...prev,
          search,
        };
      });
    }, 400);
    return () => clearTimeout(delayDebounceFn);
  }, [search]);

  const { data: savedData, refetch: refetchSaved } = useGetSavedFreelancers();
  // POST /api/client/saved-freelancers toggles (save <-> unsave); there is no DELETE route.
  const toggleMut = useSaveFreelancer();

  const freelancers = data?.profiles || [];
  const savedList = savedData?.freelancers || savedData?.savedFreelancers || [];
  const savedIds = new Set(savedList.map((s: any) => s.freelancerProfile?._id || s.freelancerId || s._id));

  const handleSearch = () => {
    setAppliedFilters(prev => ({
      ...prev,
      search,
    }));
  };

  const applyFilters = () => {
    setAppliedFilters({
      search,
      minRate: minRate ? parseFloat(minRate) : undefined,
      maxRate: maxRate ? parseFloat(maxRate) : undefined,
      location,
      skills: skills ? skills.split(',').map((s: string) => s.trim()).filter((s: string) => s.length > 0) : [],
    });
    setShowFilterModal(false);
  };

  const clearFilters = () => {
    setSearch('');
    setMinRate('');
    setMaxRate('');
    setLocation('');
    setSkills('');
    setAppliedFilters({
      search: '',
      minRate: undefined,
      maxRate: undefined,
      location: '',
      skills: [],
    });
    setShowFilterModal(false);
  };

  const toggleSave = (freelancerId: string) => {
    // A second tap while the first is in flight would toggle it straight back.
    if (toggleMut.isPending) return;
    toggleMut.mutate(freelancerId, {
      onSuccess: () => refetchSaved(),
      onError: (err: any) =>
        Alert.alert('Error', apiErrorMessage(err, 'Failed to update saved freelancers. Please try again.')),
    });
  };

  const getInitials = (name: string) => {
    const parts = name?.trim().split(/\s+/) || [];
    return parts.length >= 2
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : (name || 'U').substring(0, 2).toUpperCase();
  };

  const renderFreelancer = ({ item }: { item: any }) => {
    const isSaved = savedIds.has(item.userId || item._id);
    return (
      <View style={[styles.card, numColumns > 1 && styles.cardInGrid]}>
        <View style={styles.cardHeader}>
          <TouchableOpacity
            style={styles.profileTap}
            onPress={() => navigation.navigate('ClientFreelancerProfile', { userId: item.userId || item._id })}>
            <View style={[styles.avatarCircle, { backgroundColor: Colors.accentNavy }]}>
              <Text style={styles.avatarText}>{getInitials(item.name || 'Anonymous')}</Text>
            </View>
            <View style={styles.infoCol}>
              <Text style={styles.nameText} numberOfLines={1}>{item.name || 'Anonymous'}</Text>
              <Text style={styles.titleText} numberOfLines={1}>{item.title || 'Freelancer'}</Text>
              {item.location && (
                <Text style={styles.locationText} numberOfLines={1}>
                  <Icon name="map-pin" size={10} color={Colors.textSecondary} /> {item.location}
                </Text>
              )}
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.saveBtn}
            onPress={() => toggleSave(item.userId || item._id)}
            accessibilityRole="button"
            accessibilityLabel={isSaved ? 'Saved' : 'Save'}>
            <Icon
              name="bookmark"
              size={20}
              color={isSaved ? Colors.accent : Colors.textMuted}
              style={isSaved ? styles.savedIcon : null}
            />
          </TouchableOpacity>
        </View>

        <View style={styles.metricsRow}>
          <View style={styles.metric}>
            <Text style={styles.metricVal}>{item.hourlyRate ? `$${item.hourlyRate}/hr` : 'Not set'}</Text>
            <Text style={styles.metricLabel}>Rate</Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricVal}>{item.rating ? <><Text style={styles.star}>★</Text> {item.rating}</> : 'New'}</Text>
            <Text style={styles.metricLabel}>Rating</Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricVal}>{item.completedJobs || 0}</Text>
            <Text style={styles.metricLabel}>Jobs Done</Text>
          </View>
        </View>

        {item.skills && item.skills.length > 0 && (
          <View style={styles.skillsRow}>
            {item.skills.slice(0, 4).map((s: string, idx: number) => (
              <View key={idx} style={styles.skillChip}>
                <Text style={styles.skillChipText}>{s}</Text>
              </View>
            ))}
          </View>
        )}

        <TouchableOpacity
          style={styles.viewProfileBtn}
          onPress={() => navigation.navigate('ClientFreelancerProfile', { userId: item.userId || item._id })}>
          <Text style={styles.viewProfileBtnText}>View Profile</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ClientHeader title="Find Talent" showBack={true} showMenu={false} showFindTalent={false} />

      <View style={[styles.searchBarRow, centeredContent]}>
        <View style={styles.searchInputWrap}>
          <Icon name="search" size={16} color={Colors.textMuted} style={styles.searchIcon} />
          <TextInput
            placeholder={tab === 'agencies' ? 'Search agencies by name, services, skills...' : 'Search freelancers by title/skills...'}
            placeholderTextColor={Colors.textMuted}
            value={search}
            onChangeText={setSearch}
            onSubmitEditing={handleSearch}
            style={styles.searchInput}
          />
        </View>
        {tab === 'freelancers' && (
          <TouchableOpacity style={styles.filterBtn} onPress={() => setShowFilterModal(true)} accessibilityRole="button" accessibilityLabel="Filter Talent">
            <Icon name="sliders" size={18} color={Colors.accentNavy} />
          </TouchableOpacity>
        )}
      </View>

      <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 8 }, centeredContent]}>
        {(['freelancers', 'agencies'] as const).map(t => (
          <TouchableOpacity
            key={t}
            onPress={() => setTab(t)}
            hitSlop={{ top: 6, bottom: 6 }}
            style={{
              minHeight: 36,
              justifyContent: 'center',
              paddingHorizontal: 14,
              paddingVertical: 7,
              borderRadius: 999,
              backgroundColor: tab === t ? Colors.accentNavy : Colors.white,
              borderWidth: 1,
              borderColor: tab === t ? Colors.accentNavy : Colors.gray200,
            }}>
            <Text style={{ fontFamily: Fonts.family, fontSize: 13, color: tab === t ? Colors.white : Colors.text, fontWeight: '600' }}>
              {t === 'freelancers' ? 'Freelancers' : 'Agencies'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === 'agencies' ? (
        <AgencyResults search={agencySearch} />
      ) : isLoading ? (
        <SkeletonTalentList count={3} />
      ) : freelancers.length === 0 ? (
        <FlatList
          data={[]}
          renderItem={null}
          refreshControl={<RefreshControl refreshing={isFetching} onRefresh={refetch} tintColor={Colors.accent} />}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Icon name="users" size={48} color={Colors.gray300} />
              <Text style={styles.emptyTitle}>No freelancers found</Text>
              <Text style={styles.emptySub}>Try adjusting your search criteria or filters.</Text>
            </View>
          }
        />
      ) : (
        <FlatList
          key={`cols-${numColumns}`}
          data={freelancers}
          keyExtractor={(item) => (item.userId || item._id).toString()}
          renderItem={renderFreelancer}
          numColumns={numColumns}
          columnWrapperStyle={numColumns > 1 ? styles.columnWrapper : undefined}
          contentContainerStyle={[styles.listContent, centeredContent]}
          refreshControl={<RefreshControl refreshing={isFetching} onRefresh={refetch} tintColor={Colors.accent} />}
        />
      )}

      {/* Filter Modal */}
      <Modal visible={showFilterModal} animationType="slide" transparent onRequestClose={() => setShowFilterModal(false)}>
        <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Filter Talent</Text>
              <TouchableOpacity style={styles.closeBtn} onPress={() => setShowFilterModal(false)} accessibilityRole="button" accessibilityLabel="Close">
                <Icon name="x" size={20} color={Colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalForm} keyboardShouldPersistTaps="handled">
              <Text style={styles.filterLabel}>Hourly Rate (USD)</Text>
              <View style={styles.rateRange}>
                <TextInput
                  placeholder="Min"
                  placeholderTextColor={Colors.textMuted}
                  keyboardType="numeric"
                  value={minRate}
                  onChangeText={setMinRate}
                  style={styles.rangeInput}
                />
                <Text style={styles.rangeDash}>—</Text>
                <TextInput
                  placeholder="Max"
                  placeholderTextColor={Colors.textMuted}
                  keyboardType="numeric"
                  value={maxRate}
                  onChangeText={setMaxRate}
                  style={styles.rangeInput}
                />
              </View>

              <Text style={styles.filterLabel}>Location</Text>
              <TextInput
                placeholder="e.g. India, United States"
                placeholderTextColor={Colors.textMuted}
                value={location}
                onChangeText={setLocation}
                style={styles.modalTextInput}
              />

              <Text style={styles.filterLabel}>Skills (comma separated)</Text>
              <TextInput
                placeholder="e.g. React, Node.js, Python"
                placeholderTextColor={Colors.textMuted}
                value={skills}
                onChangeText={setSkills}
                style={styles.modalTextInput}
              />
            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.clearBtn} onPress={clearFilters}>
                <Text style={styles.clearBtnText}>Clear All</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.applyBtn} onPress={applyFilters}>
                <Text style={styles.applyBtnText}>Apply Filters</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  searchBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
  },
  searchInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.sm,
  },
  searchIcon: {
    marginRight: Spacing.xs,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    height: 44,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
  },
  filterBtn: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.gray200,
    justifyContent: 'center',
    alignItems: 'center',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    padding: Spacing.base,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.gray200,
    ...Shadows.sm,
  },
  cardInGrid: {
    flex: 1,
    minWidth: 0,
  },
  columnWrapper: {
    gap: Spacing.md,
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -Spacing.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  profileTap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: Spacing.md,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontWeight: Typography.bold,
    fontSize: Typography.base,
  },
  infoCol: {
    flex: 1,
    minWidth: 0,
  },
  nameText: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
  },
  titleText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  locationText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  saveBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -Spacing.sm,
    marginRight: -Spacing.sm,
  },
  savedIcon: {
    // Fill option or styled accent color
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.gray100,
    paddingVertical: Spacing.md,
    marginVertical: Spacing.md,
  },
  metric: {
    flex: 1,
    alignItems: 'center',
  },
  star: { color: '#F59E0B' },
  metricVal: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
  },
  metricLabel: {
    fontFamily: Fonts.family,
    fontSize: 10,
    color: Colors.textSecondary,
    marginTop: 2,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  skillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: Spacing.md,
  },
  skillChip: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  skillChipText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
  },
  viewProfileBtn: {
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.accentNavy,
    borderRadius: BorderRadius.lg,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewProfileBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
  },
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 100,
    paddingHorizontal: Spacing.xl,
  },
  emptyTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
    marginTop: Spacing.md,
  },
  emptySub: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.xs,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: BorderRadius['2xl'],
    borderTopRightRadius: BorderRadius['2xl'],
    padding: Spacing.lg,
    maxHeight: '80%',
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
    paddingBottom: Spacing.md,
  },
  modalTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
  },
  modalForm: {
    marginVertical: Spacing.lg,
  },
  filterLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
    marginBottom: Spacing.sm,
  },
  rateRange: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  rangeInput: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.sm,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    backgroundColor: Colors.primaryLight,
  },
  rangeDash: {
    paddingHorizontal: Spacing.sm,
    color: Colors.textSecondary,
  },
  modalTextInput: {
    height: 44,
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.sm,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    backgroundColor: Colors.primaryLight,
    marginBottom: Spacing.lg,
  },
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  clearBtn: {
    flex: 1,
    height: 48,
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
    borderColor: Colors.accentNavy,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
  },
  applyBtn: {
    flex: 1,
    height: 48,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  applyBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.white,
  },
});

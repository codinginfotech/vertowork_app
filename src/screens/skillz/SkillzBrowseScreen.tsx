/**
 * VertoWork Mobile — Browse Skillz (website: /skillz, ServicesBrowse.tsx)
 */
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  FlatList,
  RefreshControl,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import {useNavigation, useRoute} from '@react-navigation/native';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {useSkillzList} from '../../hooks/useSkillz';
import {
  PRICE_UNIT_OPTIONS,
  SKILLZ_PAGE_SIZE,
  SORT_OPTIONS,
  PriceUnit,
  ServiceFilters,
} from '../../api/skillzApi';
import {CATEGORY_NAMES} from '../../constants/categories';
import SkillzCard, {SkeletonSkillzCard} from '../../components/skillz/SkillzCard';
import SelectSheet from '../../components/skillz/SelectSheet';

const CATEGORY_OPTIONS = [
  {value: '', label: 'All categories'},
  ...CATEGORY_NAMES.map(c => ({value: c, label: c})),
];
const UNIT_OPTIONS = [
  {value: '', label: 'Any unit'},
  ...PRICE_UNIT_OPTIONS.map(o => ({value: o.value, label: o.label})),
];

export default function SkillzBrowseScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();

  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<string>(route.params?.category || '');
  const [priceUnit, setPriceUnit] = useState<PriceUnit | ''>('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minDraft, setMinDraft] = useState('');
  const [maxDraft, setMaxDraft] = useState('');
  const [sort, setSort] = useState<NonNullable<ServiceFilters['sort']>>('newest');
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const listRef = useRef<FlatList>(null);

  // A category tapped on a detail page's breadcrumb re-opens this screen with it.
  // `crumbAt` changes on every tap, so tapping the same crumb again still
  // re-applies the category even if a different filter was picked in between.
  useEffect(() => {
    if (route.params?.category !== undefined) {
      setCategory(route.params.category);
      setPage(1);
    }
  }, [route.params?.category, route.params?.crumbAt]);

  // Debounce the search box like the website (350ms).
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const filters: ServiceFilters = useMemo(
    () => ({q, category, priceUnit, minPrice, maxPrice, sort, page, limit: SKILLZ_PAGE_SIZE}),
    [q, category, priceUnit, minPrice, maxPrice, sort, page],
  );
  const {data, isLoading, isError, isFetching, refetch} = useSkillzList(filters);

  const services = data?.services || [];
  const pagination = data?.pagination;
  const hasFilters = !!(q || category || priceUnit || minPrice || maxPrice);
  const activeFilterCount = [category, priceUnit, minPrice || maxPrice].filter(Boolean).length;

  const withReset = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };

  const applyPriceRange = () => {
    setMinPrice(minDraft.trim());
    setMaxPrice(maxDraft.trim());
    setPage(1);
  };

  const clearAll = () => {
    setSearch('');
    setQ('');
    setCategory('');
    setPriceUnit('');
    setMinPrice('');
    setMaxPrice('');
    setMinDraft('');
    setMaxDraft('');
    setPage(1);
  };

  const goToPage = (p: number) => {
    setPage(p);
    listRef.current?.scrollToOffset({offset: 0, animated: true});
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const header = (
    <View>
      {/* Hero */}
      <View style={styles.hero}>
        <Text style={styles.heroTitle}>Browse Skillz</Text>
        <Text style={styles.heroSub}>
          Ready-made services from freelancers — priced per hour, per day or per project.
        </Text>
        <View style={styles.heroActions}>
          <TouchableOpacity
            style={styles.outlineBtn}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('MySkillz')}>
            <Icon name="layers" size={16} color={Colors.accentNavy} />
            <Text style={styles.outlineBtnText}>My Skillz</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.accentBtn}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('SkillzForm')}>
            <Icon name="plus" size={16} color={Colors.white} />
            <Text style={styles.accentBtnText}>Post a Skillz</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Search */}
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Icon name="search" size={18} color={Colors.textSecondary} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search Skillz — e.g. website, logo, video editing"
            placeholderTextColor={Colors.textMuted}
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
          />
          {!!search && (
            <TouchableOpacity
              onPress={() => setSearch('')}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Clear search">
              <Icon name="x" size={16} color={Colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity
          style={[styles.filterToggle, showFilters && styles.filterToggleActive]}
          onPress={() => setShowFilters(s => !s)}
          accessibilityRole="button"
          accessibilityLabel={
            activeFilterCount > 0 ? `Filters, ${activeFilterCount} active` : 'Filters'
          }
          accessibilityState={{expanded: showFilters}}>
          <Icon name="sliders" size={18} color={showFilters ? Colors.white : Colors.accentNavy} />
          {activeFilterCount > 0 && (
            <View style={styles.filterBadge}>
              <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* Filters */}
      {showFilters && (
        <View style={styles.filtersCard}>
          <View style={styles.filtersHeader}>
            <Text style={styles.filtersTitle}>Filters</Text>
            {hasFilters && (
              <TouchableOpacity onPress={clearAll}>
                <Text style={styles.clearLink}>Clear all</Text>
              </TouchableOpacity>
            )}
          </View>
          <SelectSheet
            label="Category"
            value={category}
            options={CATEGORY_OPTIONS}
            onChange={withReset(setCategory)}
          />
          <View style={{height: Spacing.md}} />
          <SelectSheet
            label="Priced"
            value={priceUnit}
            options={UNIT_OPTIONS}
            onChange={withReset(v => setPriceUnit(v as PriceUnit | ''))}
          />
          <Text style={[styles.filterLabel, {marginTop: Spacing.md}]}>Price range</Text>
          <View style={styles.priceRow}>
            <TextInput
              style={styles.priceInput}
              placeholder="Min"
              placeholderTextColor={Colors.textMuted}
              keyboardType="numeric"
              value={minDraft}
              onChangeText={setMinDraft}
              onEndEditing={applyPriceRange}
            />
            <Text style={styles.priceDash}>–</Text>
            <TextInput
              style={styles.priceInput}
              placeholder="Max"
              placeholderTextColor={Colors.textMuted}
              keyboardType="numeric"
              value={maxDraft}
              onChangeText={setMaxDraft}
              onEndEditing={applyPriceRange}
            />
          </View>
        </View>
      )}

      {/* Results header */}
      <View style={styles.resultsRow}>
        <Text style={styles.resultsText}>
          {pagination ? `${pagination.total} Skillz found` : ' '}
          {isFetching && !isLoading ? <Text style={styles.updating}> (updating…)</Text> : null}
        </Text>
        <View style={{width: 170}}>
          <SelectSheet
            value={sort}
            options={SORT_OPTIONS}
            title="Sort by"
            onChange={withReset(v => setSort(v as NonNullable<ServiceFilters['sort']>))}
          />
        </View>
      </View>

      {isLoading && [1, 2, 3].map(i => <SkeletonSkillzCard key={i} />)}
      {isError && !isLoading && (
        <Text style={styles.errorText}>Could not load Skillz. Pull down to try again.</Text>
      )}
    </View>
  );

  const empty =
    isLoading || isError ? null : (
      <View style={styles.empty}>
        <Icon name="zap" size={44} color={Colors.textMuted} />
        {hasFilters ? (
          <>
            <Text style={styles.emptyTitle}>No Skillz match those filters</Text>
            <TouchableOpacity style={[styles.outlineBtn, {marginTop: Spacing.base}]} onPress={clearAll}>
              <Text style={styles.outlineBtnText}>Clear filters</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={styles.emptyTitle}>No Skillz yet</Text>
            <Text style={styles.emptySub}>Be the first to post a Skillz.</Text>
            <TouchableOpacity
              style={[styles.accentBtn, {marginTop: Spacing.base, flex: 0, paddingHorizontal: 20}]}
              onPress={() => navigation.navigate('SkillzForm')}>
              <Icon name="plus" size={16} color={Colors.white} />
              <Text style={styles.accentBtnText}>Post a Skillz</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    );

  const footer =
    pagination && pagination.totalPages > 1 ? (
      <View style={styles.pagination}>
        <TouchableOpacity
          style={[styles.pageBtn, page <= 1 && styles.pageBtnDisabled]}
          disabled={page <= 1}
          onPress={() => goToPage(page - 1)}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="Previous page"
          accessibilityState={{disabled: page <= 1}}>
          <Icon name="chevron-left" size={18} color={Colors.textSecondary} />
        </TouchableOpacity>
        <Text style={styles.pageInfo}>
          Page {pagination.page} of {pagination.totalPages}
        </Text>
        <TouchableOpacity
          style={[styles.pageBtn, !pagination.hasMore && styles.pageBtnDisabled]}
          disabled={!pagination.hasMore}
          onPress={() => goToPage(page + 1)}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="Next page"
          accessibilityState={{disabled: !pagination.hasMore}}>
          <Icon name="chevron-right" size={18} color={Colors.textSecondary} />
        </TouchableOpacity>
      </View>
    ) : (
      <View style={{height: Spacing.xl}} />
    );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Go back">
          <Icon name="arrow-left" size={20} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Skillz</Text>
      </View>

      <FlatList
        ref={listRef}
        data={isLoading ? [] : services}
        keyExtractor={s => s._id}
        renderItem={({item}) => (
          <SkillzCard
            service={item}
            onPress={() => navigation.navigate('SkillzDetail', {id: item._id})}
          />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accentNavy} />
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.primaryLight},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: 14,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
    ...Shadows.sm,
  },
  backBtn: {padding: 6},
  headerTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
    marginLeft: Spacing.md,
  },
  listContent: {padding: Spacing.base},

  hero: {marginBottom: Spacing.base},
  heroTitle: {fontFamily: Fonts.family, fontSize: Typography['2xl'], fontWeight: Typography.bold, color: Colors.accentNavy},
  heroSub: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginTop: 6,
    lineHeight: 19,
  },
  heroActions: {flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.base},
  outlineBtn: {
    flex: 1,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.accentNavy,
    backgroundColor: Colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  outlineBtnText: {fontFamily: Fonts.family, color: Colors.accentNavy, fontWeight: Typography.semibold, fontSize: Typography.sm},
  accentBtn: {
    flex: 1,
    height: 44,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  accentBtnText: {fontFamily: Fonts.family, color: Colors.white, fontWeight: Typography.semibold, fontSize: Typography.sm},

  searchRow: {flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.md},
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    height: 46,
  },
  searchInput: {fontFamily: Fonts.family, flex: 1, fontSize: Typography.sm, color: Colors.text, paddingVertical: 0},
  filterToggle: {
    width: 46,
    height: 46,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.gray200,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterToggleActive: {backgroundColor: Colors.accentNavy, borderColor: Colors.accentNavy},
  filterBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterBadgeText: {fontFamily: Fonts.family, color: Colors.white, fontSize: 10, fontWeight: Typography.bold},

  filtersCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.gray200,
    padding: Spacing.base,
    marginBottom: Spacing.md,
  },
  filtersHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  filtersTitle: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.bold, color: Colors.text},
  clearLink: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.accent},
  filterLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
    marginBottom: 6,
  },
  priceRow: {flexDirection: 'row', alignItems: 'center', gap: Spacing.sm},
  priceInput: {
    fontFamily: Fonts.family,
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    fontSize: Typography.sm,
    color: Colors.text,
  },
  priceDash: {fontFamily: Fonts.family, color: Colors.textSecondary, fontSize: Typography.base},

  resultsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  resultsText: {fontFamily: Fonts.family, flex: 1, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.text},
  updating: {fontFamily: Fonts.family, fontWeight: Typography.regular, color: Colors.textMuted},
  errorText: {fontFamily: Fonts.family, color: Colors.error, fontSize: Typography.sm, paddingVertical: Spacing.lg},

  empty: {alignItems: 'center', paddingVertical: 48},
  emptyTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginTop: Spacing.md,
  },
  emptySub: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, marginTop: 6},

  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.base,
    marginTop: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  pageBtn: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.gray300,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageBtnDisabled: {opacity: 0.4},
  pageInfo: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary},
});

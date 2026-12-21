import React, {useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  useWindowDimensions,
} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation} from '@react-navigation/native';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {useBidInsights} from '../../hooks/useProfile';
import {SkeletonBidInsights} from '../../components/common/SkeletonLoader';
import ScreenHeader from '../../components/common/ScreenHeader';
import {getPrivacyAwareName} from '../../utils/chatUtils';
import {getCurrencySymbol} from '../../utils/currency';

type BidStatus = 'pending' | 'accepted' | 'rejected' | string;

const STATUS_COLORS: Record<string, {dot: string; bg: string; text: string}> = {
  pending:   {dot: '#22c55e', bg: '#dcfce7', text: '#16a34a'},
  active:    {dot: '#22c55e', bg: '#dcfce7', text: '#16a34a'},
  accepted:  {dot: '#16a34a', bg: '#bbf7d0', text: '#166534'},
  rejected:  {dot: '#ef4444', bg: '#fee2e2', text: '#b91c1c'},
};

// Jobs posted on VertoWork are INR unless they say otherwise.
function formatMoney(amount?: number, currency?: string): string {
  const n = Number(amount);
  if (Number.isNaN(n)) return '—';
  const code = (currency || 'INR').toUpperCase();
  const sym = getCurrencySymbol(code);
  const formatted = n.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  // Symbol alone ("₹900.00"); the code only when there is no known symbol.
  return sym === code ? `${code} ${formatted}` : `${sym}${formatted}`;
}

const COUNTRY_FLAGS: Record<string, string> = {
  US: '🇺🇸', IN: '🇮🇳', PK: '🇵🇰', JP: '🇯🇵', UK: '🇬🇧', CA: '🇨🇦', AU: '🇦🇺',
};

function getFlag(country?: string): string | null {
  if (!country) return null;
  const u = country.toUpperCase();
  if (u.includes('UNITED STATES') || u === 'US' || u.includes('USA')) return '🇺🇸';
  if (u.includes('INDIA') || u === 'IN') return '🇮🇳';
  if (u.includes('PAKISTAN') || u === 'PK') return '🇵🇰';
  if (u.includes('JAPAN') || u === 'JP') return '🇯🇵';
  if (u.includes('CANADA') || u === 'CA') return '🇨🇦';
  if (u.includes('AUSTRALIA') || u === 'AU') return '🇦🇺';
  if (u.length === 2 && COUNTRY_FLAGS[u]) return COUNTRY_FLAGS[u];
  return null;
}

export default function FreelancerBidInsightsScreen() {
  const navigation = useNavigation<any>();
  const {width} = useWindowDimensions();
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);

  const {data, isLoading, refetch} = useBidInsights(page, 10);

  const bids = data?.bidInsights || [];
  // The totals are in the bids' currency (INR when the bids don't say).
  const summarySymbol = getCurrencySymbol(
    bids.find((b: any) => b.yourBid?.currency)?.yourBid?.currency || 'INR',
  );
  const pagination = data?.pagination;
  const summary = data?.summary;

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

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScreenHeader title="Bid Insights" onBack={handleBack} applyTopInset={false} />

      {isLoading && page === 1 ? (
        <ScrollView
          style={styles.container}
          contentContainerStyle={isWide && styles.wideContent}
          showsVerticalScrollIndicator={false}>
          <SkeletonBidInsights />
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scrollContent, isWide && styles.wideContent]}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accent} />}>

          <Text style={styles.pageSub}>Track all your proposals and their performance</Text>

        {/* Summary Cards */}
        {summary && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.summaryScroll}
            contentContainerStyle={styles.summaryScrollContent}>
            <View style={[styles.summaryCard, {backgroundColor: '#eff6ff'}]}>
              <Text style={styles.summaryValue}>{summary.total || 0}</Text>
              <Text style={styles.summaryLabel}>Total Bids</Text>
            </View>
            <View style={[styles.summaryCard, {backgroundColor: '#fef9c3'}]}>
              <Text style={[styles.summaryValue, {color: '#ca8a04'}]}>{summary.pending || 0}</Text>
              <Text style={styles.summaryLabel}>Pending</Text>
            </View>
            <View style={[styles.summaryCard, {backgroundColor: '#f0fdf4'}]}>
              <Text style={[styles.summaryValue, {color: '#16a34a'}]}>{summary.shortlisted || 0}</Text>
              <Text style={styles.summaryLabel}>Shortlisted</Text>
            </View>
            <View style={[styles.summaryCard, {backgroundColor: '#dcfce7'}]}>
              <Text style={[styles.summaryValue, {color: '#166534'}]}>{summary.accepted || 0}</Text>
              <Text style={styles.summaryLabel}>Accepted</Text>
            </View>
            <View style={[styles.summaryCard, {backgroundColor: '#fee2e2'}]}>
              <Text style={[styles.summaryValue, {color: '#b91c1c'}]}>{summary.rejected || 0}</Text>
              <Text style={styles.summaryLabel}>Rejected</Text>
            </View>
          </ScrollView>
        )}

        {/* Avg Bid Value Card */}
        {summary && (
          <View style={styles.avgBidCard}>
            <View style={styles.avgBidCol}>
              <Text style={styles.avgBidLabel}>Total Bid Value</Text>
              <Text style={styles.avgBidValue}>
                {summarySymbol}
                {Number(summary.totalBidValue || 0).toLocaleString('en-IN')}
              </Text>
            </View>
            <View style={styles.avgBidDivider} />
            <View style={styles.avgBidCol}>
              <Text style={styles.avgBidLabel}>Average Bid</Text>
              <Text style={styles.avgBidValue}>
                {summarySymbol}
                {Number(summary.averageBid || 0).toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}
              </Text>
            </View>
          </View>
        )}

        {/* Bid Cards */}
        {bids.length === 0 ? (
          <View style={styles.emptyState}>
            <Icon name="bar-chart-2" size={44} color={Colors.gray400} style={styles.emptyIcon} />
            <Text style={styles.emptyTitle}>No bids yet</Text>
            <Text style={styles.emptySub}>Your bids on projects will appear here once you submit proposals.</Text>
          </View>
        ) : (
          bids.map((bid: any) => {
            const statusKey = (bid.status || 'pending').toLowerCase();
            const statusStyle = STATUS_COLORS[statusKey] || STATUS_COLORS.pending;
            const bidRank = bid.bidRank;
            const rankText = bidRank?.current >= 100
              ? `#100+ of ${bidRank.total} bids`
              : bidRank
              ? `#${bidRank.current} of ${bidRank.total} bids`
              : '—';
            const timeToBid = bid.timeToBid?.expired ? 'Expired' : bid.timeToBid?.formatted || '—';

            return (
              <View key={bid.proposalId} style={styles.bidCard}>
                {/* Project Title + Status Dot */}
                <View style={styles.bidHeader}>
                  <View style={[styles.statusDot, {backgroundColor: statusStyle.dot}]} />
                  <Text style={styles.projectTitle} numberOfLines={2}>
                    {bid.project?.title || 'Untitled Project'}
                  </Text>
                  <View style={[styles.statusBadge, {backgroundColor: statusStyle.bg}]}>
                    <Text style={[styles.statusBadgeText, {color: statusStyle.text}]}>
                      {statusKey.charAt(0).toUpperCase() + statusKey.slice(1)}
                    </Text>
                  </View>
                </View>

                {/* Bid details */}
                <View style={styles.bidInfoGrid}>
                  <View style={styles.bidInfoItem}>
                    <Text style={styles.bidInfoLabel}>Time to Bid</Text>
                    <Text style={styles.bidInfoValue}>{timeToBid}</Text>
                  </View>
                  <View style={styles.bidInfoItem}>
                    <Text style={styles.bidInfoLabel}>Bid Rank</Text>
                    <Text style={styles.bidInfoValue}>{rankText}</Text>
                  </View>
                  <View style={styles.bidInfoItem}>
                    <Text style={styles.bidInfoLabel}>Your Bid</Text>
                    <Text style={[styles.bidInfoValue, {color: Colors.text, fontFamily: Fonts.family, fontWeight: Typography.bold}]}>
                      {formatMoney(bid.yourBid?.amount, bid.yourBid?.currency)}
                    </Text>
                  </View>
                  <View style={styles.bidInfoItem}>
                    <Text style={styles.bidInfoLabel}>Winning Bid</Text>
                    <Text style={styles.bidInfoValue}>
                      {bid.winningBid ? formatMoney(bid.winningBid.amount, bid.winningBid.currency) : '—'}
                    </Text>
                  </View>
                </View>

                {/* Client Row */}
                <View style={styles.clientRow}>
                  <Text style={styles.clientFlag}>
                    {getFlag(bid.clientInformation?.country) ?? <Icon name="globe" size={14} color={Colors.textSecondary} />}
                  </Text>
                  <Text style={styles.clientNameText} numberOfLines={1}>{bid.clientInformation?.name ? getPrivacyAwareName({name: bid.clientInformation.name, role: 'client'}, 'freelancer') : 'Client'}</Text>
                  {(bid.clientInformation?.rating ?? 0) > 0 && (
                    <Text style={styles.clientRating}><Text style={styles.star}>★</Text> {bid.clientInformation.rating}</Text>
                  )}
                  <Text style={styles.jobsPosted}>
                    {bid.clientInformation?.totalJobsPosted || 0} jobs posted
                  </Text>
                </View>

                {/* Chat indicator */}
                {bid.chatInitiated && (
                  <View style={styles.chatRow}>
                    <View style={styles.chatBadge}>
                      <Text style={styles.chatBadgeText}><Icon name="message-circle" size={11} /> Chat started</Text>
                    </View>
                  </View>
                )}
              </View>
            );
          })
        )}

        {/* Pagination */}
        {pagination && pagination.pages > 1 && (
          <View style={styles.pagination}>
            <TouchableOpacity
              style={[styles.pageBtn, page === 1 && styles.pageBtnDisabled]}
              disabled={page === 1}
              onPress={() => setPage(p => Math.max(1, p - 1))}>
              <Text style={styles.pageBtnText}>Previous</Text>
            </TouchableOpacity>
            <Text style={styles.pageInfo}>
              {page} / {pagination.pages}
            </Text>
            <TouchableOpacity
              style={[styles.pageBtn, page === pagination.pages && styles.pageBtnDisabled]}
              disabled={page === pagination.pages}
              onPress={() => setPage(p => Math.min(pagination.pages, p + 1))}>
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

  // Summary
  summaryScroll: {marginBottom: Spacing.md},
  summaryScrollContent: {flexGrow: 1},
  summaryCard: {borderRadius: BorderRadius.xl, padding: Spacing.md, marginRight: Spacing.sm, alignItems: 'center', minWidth: 80, flexGrow: 1, borderWidth: 1, borderColor: Colors.gray200},
  summaryValue: {fontFamily: Fonts.family, fontSize: Typography.xl, fontWeight: Typography.bold, color: Colors.text},
  summaryLabel: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 2},

  avgBidCard: {backgroundColor: Colors.white, borderRadius: BorderRadius.xl, flexDirection: 'row', padding: Spacing.lg, marginBottom: Spacing.lg, ...Shadows.sm, borderWidth: 1, borderColor: Colors.gray200},
  avgBidCol: {flex: 1, alignItems: 'center', paddingHorizontal: 4},
  avgBidDivider: {width: 1, backgroundColor: Colors.gray200},
  avgBidLabel: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, marginBottom: 4},
  avgBidValue: {fontFamily: Fonts.family, fontSize: Typography.lg, fontWeight: Typography.bold, color: Colors.text},

  // Empty State
  emptyState: {alignItems: 'center', paddingVertical: 60},
  emptyIcon: {marginBottom: Spacing.md},
  emptyTitle: {fontFamily: Fonts.family, fontSize: Typography.lg, fontWeight: Typography.bold, color: Colors.text, marginBottom: 8},
  emptySub: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, textAlign: 'center', paddingHorizontal: 20},

  // Bid Cards
  bidCard: {backgroundColor: Colors.white, borderRadius: BorderRadius.xl, padding: Spacing.lg, marginBottom: Spacing.md, ...Shadows.sm, borderWidth: 1, borderColor: Colors.gray200},
  bidHeader: {flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm, marginBottom: Spacing.md},
  statusDot: {width: 8, height: 8, borderRadius: 4, marginTop: 6, flexShrink: 0},
  projectTitle: {flex: 1, fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.semibold, color: Colors.text},
  statusBadge: {paddingHorizontal: 8, paddingVertical: 4, borderRadius: BorderRadius.full, flexShrink: 0},
  statusBadgeText: {fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.semibold},

  bidInfoGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md, borderTopWidth: 1, borderTopColor: Colors.gray200, borderBottomWidth: 1, borderBottomColor: Colors.gray200, paddingVertical: Spacing.md, marginBottom: Spacing.md},
  bidInfoItem: {flex: 1, minWidth: '40%'},
  bidInfoLabel: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted, marginBottom: 2},
  bidInfoValue: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary},

  clientRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.xs},
  clientFlag: {fontFamily: Fonts.family, fontSize: 20},
  clientNameText: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, fontWeight: Typography.medium, flexGrow: 1, flexShrink: 1, minWidth: 80},
  star: {color: '#F59E0B'},
  clientRating: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.text},
  jobsPosted: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted},

  chatRow: {marginTop: Spacing.sm},
  chatBadge: {alignSelf: 'flex-start', backgroundColor: '#eff6ff', paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full},
  chatBadgeText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: '#3b82f6', fontWeight: Typography.medium},

  // Pagination
  pagination: {flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, justifyContent: 'space-between', alignItems: 'center', marginTop: Spacing.lg},
  pageBtn: {minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: BorderRadius.lg, backgroundColor: Colors.white, borderWidth: 1, borderColor: Colors.gray300},
  pageBtnDisabled: {opacity: 0.5},
  pageBtnText: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.textSecondary},
  pageInfo: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary},
});

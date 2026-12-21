/**
 * FreelancerPlansScreen — "My Plan & Bids", read-only.
 * Shows the plan in force, the bids left and past payments. Nothing is sold
 * here and nothing points to where plans are sold: Google Play requires its own
 * billing for digital goods.
 */
import React, {useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Share,
  ActivityIndicator,
  RefreshControl,
  useWindowDimensions,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import BidIcon from '../../components/common/BidIcon';
import ScreenHeader from '../../components/common/ScreenHeader';
import {SkeletonCard, SkeletonText, SkeletonBox} from '../../components/common/SkeletonLoader';
import {useAgencyMode} from '../../hooks/useAccount';
import {useFreelancerPlans, type Plan, type Invoice} from '../../hooks/usePayment';
import {useAuthStore} from '../../store/authStore';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {apiErrorMessage} from '../../utils/errors';

// ── Helpers ────────────────────────────────────────────────────
const formatDate = (d: string) =>
  new Date(d).toLocaleDateString('en-IN', {day: 'numeric', month: 'long', year: 'numeric'});

const formatShortDate = (d: string) =>
  new Date(d).toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric'});

// Generate invoice text for sharing
const generateInvoiceText = (inv: Invoice, userName: string, userEmail: string): string => {
  const date = formatShortDate(inv.purchasedAt);
  const id = inv.orderId || inv.paymentId || 'N/A';
  const amount = inv.amountUSD != null ? `$${inv.amountUSD.toFixed(2)}` : 'Free';
  const bids = inv.bids || inv.bidsAdded || '-';
  const expiry = inv.planExpiry ? `\nValid Until: ${formatShortDate(inv.planExpiry)}` : '';

  return `
══════════════════════════════
       VertoWork
       INVOICE
══════════════════════════════

Date:         ${date}
Invoice #:    ${id}

Billed To:    ${userName}
Email:        ${userEmail}

──────────────────────────────
Description:  ${inv.label}${expiry}
Bids:         ${bids}
Amount:       ${amount}
──────────────────────────────
TOTAL:        ${amount}
══════════════════════════════

Thank you for your business!
support@vertowork.com
  `.trim();
};

export default function FreelancerPlansScreen() {
  const {width} = useWindowDimensions();
  const isWide = width >= 600;
  const {user} = useAuthStore();
  // Agency mode: the server answers with the agency's plan and bids.
  const agency = useAgencyMode();

  const [sharingInvoiceId, setSharingInvoiceId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const {data, isLoading, refetch, error, isError} = useFreelancerPlans();

  const subscription = data?.subscription;
  const invoices = data?.invoices ?? [];

  const isOnPlus =
    (subscription?.planKey === 'plus' || subscription?.planKey === 'agency_plus') &&
    subscription.isPlanActive &&
    !!subscription.planExpiry &&
    new Date(subscription.planExpiry) > new Date();

  const planName = `${agency ? 'Agency ' : ''}${isOnPlus ? 'Plus' : 'Basic'} plan`;
  // The features list describes the freelancer plans, not the agency ones.
  const features = agency
    ? []
    : data?.plans.find((p: Plan) => p.planKey === (isOnPlus ? 'plus' : 'basic'))?.features ?? [];

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  // The app has no PDF writer, so it shares the invoice details as text.
  const handleDownloadInvoice = async (inv: Invoice) => {
    const id = inv.orderId || inv.paymentId || String(Date.now());
    setSharingInvoiceId(id);
    try {
      await Share.share({
        title: `VertoWork Invoice ${inv.orderId || inv.paymentId || ''}`.trim(),
        message: generateInvoiceText(inv, user?.name || 'Customer', user?.email || ''),
      });
    } catch (e: any) {
      Alert.alert('Download Error', e?.message || 'Could not share the invoice.');
    } finally {
      setSharingInvoiceId(null);
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScreenHeader title="My Plan & Bids" applyTopInset={false} />
        <ScrollView contentContainerStyle={[styles.content, isWide && styles.wideContent]}>
          <SkeletonCard>
            <SkeletonText width="40%" height={16} />
            <SkeletonText width="80%" height={12} style={{marginTop: 10}} />
            <SkeletonBox width="100%" height={40} style={{marginTop: 15}} />
          </SkeletonCard>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScreenHeader title="My Plan & Bids" applyTopInset={false} />

      <ScrollView
        contentContainerStyle={[styles.content, isWide && styles.wideContent]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accent} />}>

        {isError && (
          <View style={styles.errorBox}>
            <Icon name="alert-circle" size={16} color="#dc2626" />
            <Text style={styles.errorText}>
              {apiErrorMessage(error, 'Could not load your plan. Pull down to try again.')}
            </Text>
          </View>
        )}

        {subscription && (
          <>
            <View style={styles.card}>
              <View style={styles.cardRow}>
                <View style={styles.iconBox}>
                  <Icon name={isOnPlus ? 'star' : 'zap'} size={18} color={Colors.white} />
                </View>
                <View style={styles.flexText}>
                  <Text style={styles.label}>Current plan</Text>
                  <Text style={styles.value}>{planName}</Text>
                  {isOnPlus && (
                    <Text style={styles.note}>Active until {formatDate(subscription.planExpiry!)}</Text>
                  )}
                </View>
              </View>
              {features.length > 0 && (
                <View style={styles.featuresList}>
                  {features.map(f => (
                    <View key={f} style={styles.featureRow}>
                      <Icon name="check" size={14} color={Colors.accentNavy} style={styles.featureIcon} />
                      <Text style={styles.featureText}>{f}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            <View style={styles.card}>
              <View style={styles.cardRow}>
                <View style={styles.iconBox}>
                  <BidIcon size={18} color={Colors.white} />
                </View>
                <View style={styles.flexText}>
                  <Text style={styles.label}>Bids remaining</Text>
                  <Text style={styles.value}>{subscription.bidsRemaining}</Text>
                </View>
              </View>
              <Text style={styles.howText}>
                Sending a proposal uses 1 bid. If a proposal can't be sent, its bid is returned.
              </Text>
            </View>
          </>
        )}

        {/* Payment History */}
        {invoices.length > 0 && (
          <View style={styles.historySection}>
            <View style={styles.historySectionHeader}>
              <Icon name="file-text" size={16} color={Colors.accent} />
              <Text style={styles.historySectionTitle}>Payment History</Text>
            </View>

            {invoices.map((inv: Invoice, i: number) => {
              const id = inv.orderId || inv.paymentId || String(i);
              return (
                <View key={i} style={styles.invoiceCard}>
                  <View style={[styles.invoiceIcon, {backgroundColor: inv.type === 'plus_plan' ? '#fff7ed' : '#fffbeb'}]}>
                    {inv.type === 'plus_plan' ? (
                      <Icon name="star" size={16} color={Colors.accent} />
                    ) : (
                      <BidIcon size={16} color={Colors.accent} />
                    )}
                  </View>
                  <View style={styles.invoiceInfo}>
                    <Text style={styles.invoiceLabel}>{inv.label}</Text>
                    <Text style={styles.invoiceDate}>
                      {formatShortDate(inv.purchasedAt)}
                      {inv.planExpiry ? ` · Expires ${formatShortDate(inv.planExpiry)}` : ''}
                    </Text>
                    {inv.orderId && (
                      <Text style={styles.invoiceOrderId} numberOfLines={1}>{inv.orderId}</Text>
                    )}
                  </View>
                  <View style={styles.invoiceRight}>
                    {inv.amountUSD != null && (
                      <Text style={styles.invoiceAmount}>${inv.amountUSD}</Text>
                    )}
                    {inv.bidsAdded != null && (
                      <Text style={styles.invoiceBids}>+{inv.bidsAdded} Bids</Text>
                    )}
                    <TouchableOpacity
                      style={styles.downloadBtn}
                      onPress={() => handleDownloadInvoice(inv)}
                      accessibilityRole="button"
                      accessibilityLabel="Download invoice"
                      disabled={sharingInvoiceId === id}>
                      {sharingInvoiceId === id ? (
                        <ActivityIndicator size="small" color={Colors.textMuted} />
                      ) : (
                        <Icon name="download" size={16} color={Colors.textMuted} />
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        <View style={{height: 32}} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.primaryLight},
  wideContent: {width: '100%', maxWidth: 720, alignSelf: 'center'},
  content: {padding: Spacing.lg, gap: Spacing.md},

  card: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.gray200,
    padding: Spacing.lg,
    ...Shadows.sm,
  },
  cardRow: {flexDirection: 'row', alignItems: 'center', gap: 12},
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.accentNavy,
    justifyContent: 'center',
    alignItems: 'center',
  },
  flexText: {flex: 1, minWidth: 0},
  label: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted},
  value: {fontFamily: Fonts.family, fontSize: Typography.lg, fontWeight: Typography.bold, color: Colors.text, marginTop: 2},
  note: {fontFamily: Fonts.family, fontSize: Typography.xs, color: '#15803d', marginTop: 2},
  howText: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, lineHeight: 20, marginTop: Spacing.md},

  featuresList: {gap: 8, marginTop: Spacing.md},
  featureRow: {flexDirection: 'row', alignItems: 'flex-start', gap: 8},
  featureIcon: {marginTop: 3},
  featureText: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, flex: 1, lineHeight: 20},

  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    backgroundColor: '#fef2f2',
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  errorText: {fontFamily: Fonts.family, fontSize: Typography.sm, color: '#dc2626', flex: 1},

  // History
  historySection: {marginTop: Spacing.sm},
  historySectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Spacing.md,
  },
  historySectionTitle: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.bold, color: Colors.text},

  invoiceCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.gray200,
    ...Shadows.sm,
  },
  invoiceIcon: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    flexShrink: 0,
  },
  invoiceInfo: {flex: 1, minWidth: 0},
  invoiceLabel: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.text},
  invoiceDate: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted, marginTop: 2},
  invoiceOrderId: {fontSize: 10, color: Colors.gray300, fontFamily: 'monospace', marginTop: 2},
  invoiceRight: {alignItems: 'flex-end', gap: 4, marginLeft: Spacing.sm},
  invoiceAmount: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.bold, color: '#1B365D'},
  invoiceBids: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.bold, color: Colors.accent},
  downloadBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.gray200,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
  },
});

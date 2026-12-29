/**
 * FreelancerPlansScreen
 * Mirrors web's /freelancer-plans page exactly:
 * - Basic vs Plus plan cards (filtered + deduplicated)
 * - Monthly/Yearly billing toggle (hidden when already on Plus)
 * - Active Plus banner (bids remaining, expiry date)
 * - Razorpay payment flow: create order → native checkout → verify → success
 * - Payment History with invoice sharing
 * - All same business rules and edge cases as the web version
 */
import React, {useState, useCallback} from 'react';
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
import BidIcon from '../../components/common/BidIcon';
import {SafeAreaView} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
// @ts-ignore
import RazorpayCheckout from 'react-native-razorpay';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {
  useFreelancerPlans,
  useCreatePlanOrder,
  useVerifyPlanPayment,
  type Plan,
  type Invoice,
} from '../../hooks/usePayment';
import {useAuthStore} from '../../store/authStore';
import {SkeletonCard, SkeletonText, SkeletonBox} from '../../components/common/SkeletonLoader';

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

// ── Main Screen ────────────────────────────────────────────────
import {useAgencyMode} from '../../hooks/useAccount';
import {AgencyPurchaseOnWebsite} from '../../components/agency/AgencyGates';
import ScreenHeader from '../../components/common/ScreenHeader';
import { apiErrorMessage, razorpayErrorMessage } from '../../utils/errors';

function FreelancerPlansScreenInner() {
  const {width} = useWindowDimensions();
  const isWide = width >= 600;
  const {user} = useAuthStore();

  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [paying, setPaying] = useState(false);
  const [sharingInvoiceId, setSharingInvoiceId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const {data, isLoading, refetch, error, isError} = useFreelancerPlans();
  const createOrder = useCreatePlanOrder();
  const verifyPayment = useVerifyPlanPayment();

  if (isError) {
    console.error('PLANS_QUERY_FAILED:', error);
  }

  const queryError = isError ? (error as any)?.message || 'Failed to load plans' : '';

  // Website: keep only basic/plus, then dedupe by planKey.
  const plans = React.useMemo(() => {
    const all: Plan[] = data?.plans ?? [];
    const filtered = all.filter(
      (p: Plan) => p.planKey === 'basic' || p.planKey === 'plus',
    );
    return Array.from(new Map(filtered.map((p: Plan) => [p.planKey, p])).values());
  }, [data?.plans]);
  const subscription = data?.subscription;
  const keyId = data?.keyId ?? '';
  const invoices = data?.invoices ?? [];

  // Same logic as web: isPlanActive + planKey=plus + planExpiry > now
  const isOnPlus =
    subscription?.planKey === 'plus' &&
    subscription?.isPlanActive &&
    !!subscription?.planExpiry &&
    new Date(subscription.planExpiry) > new Date();

  // Sync billing cycle with existing subscription
  React.useEffect(() => {
    if (subscription?.billingCycle) {
      setBillingCycle(subscription.billingCycle as 'monthly' | 'yearly');
    }
  }, [subscription?.billingCycle]);

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  // ── Razorpay Plan Upgrade Flow ─────────────────────────────
  const handleUpgradePlus = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setPaying(true);
    try {
      // 1. Create order on backend
      const orderData = await createOrder.mutateAsync({planKey: 'plus', billingCycle});
      if (!orderData.success) throw new Error(orderData.message);

      const plusPlan = plans.find((p: Plan) => p.planKey === 'plus');
      const pricing = plusPlan?.pricing?.[billingCycle];

      // 2. Open Razorpay native checkout
      const options = {
        key: orderData.keyId || keyId,
        amount: String(orderData.amount),
        currency: 'INR',
        order_id: orderData.orderId,
        name: 'VertoWork',
        description: `Plus Plan – ${billingCycle === 'yearly' ? 'Yearly' : 'Monthly'}`,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
        },
        theme: {color: '#FF6B35'},
      };

      const response = await RazorpayCheckout.open(options);

      // 3. Verify payment on backend. The card is already charged here, so a
      //    failure must carry the payment ID for support.
      let verifyData: any;
      try {
        verifyData = await verifyPayment.mutateAsync({
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature,
          planKey: 'plus',
          billingCycle,
        });
      } catch (verifyErr: any) {
        verifyData = {success: false, message: apiErrorMessage(verifyErr, '')};
      }

      if (!verifyData?.success) {
        setErrorMsg(
          `${verifyData?.message || 'Payment verification failed.'} Contact support with payment ID: ${response.razorpay_payment_id}`,
        );
        return;
      }

      const bidsTotal = verifyData.subscription?.bidsTotal ?? pricing?.bids ?? '';
      setSuccessMsg(`Plus Plan activated! You now have ${bidsTotal} bids.`);
      await refetch();
    } catch (e: any) {
      // Includes a dismissed checkout ("Payment was cancelled. No money was taken.").
      setErrorMsg(razorpayErrorMessage(e, 'Payment failed. Please try again.'));
    } finally {
      setPaying(false);
    }
  };

  // ── Invoice download ─────────────────────────────────────────
  // The website builds the invoice on the device (html2pdf). The app has no
  // PDF writer, so it shares the same invoice details as text. The old flow
  // put the login token in a browser URL, which leaked it into history/logs.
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

  // ── Loading state ──────────────────────────────────────────
  if (isLoading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScreenHeader title="Subscription Plans" applyTopInset={false} />
        <ScrollView contentContainerStyle={[styles.content, isWide && styles.wideContent]}>
          <SkeletonCard>
            <SkeletonText width="40%" height={16} />
            <SkeletonText width="80%" height={12} style={{marginTop: 10}} />
            <SkeletonBox width="100%" height={40} style={{marginTop: 15}} />
          </SkeletonCard>
          <SkeletonCard>
            <SkeletonText width="40%" height={16} />
            <SkeletonText width="80%" height={12} style={{marginTop: 10}} />
            <SkeletonBox width="100%" height={40} style={{marginTop: 15}} />
          </SkeletonCard>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const plusPlan = plans.find((p: Plan) => p.planKey === 'plus');
  const selectedPricing = plusPlan?.pricing?.[billingCycle];
  const expiryDate = subscription?.planExpiry ? formatDate(subscription.planExpiry) : null;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScreenHeader title="Subscription Plans" applyTopInset={false} />

      <ScrollView
        contentContainerStyle={[styles.content, isWide && styles.wideContent]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accent} />}>

        {/* Page subtitle */}
        <Text style={styles.pageSub}>Choose a plan that fits your freelancing goals. Upgrade anytime.</Text>

        {/* Active Plus Banner */}
        {isOnPlus && expiryDate && (
          <View style={styles.activeBanner}>
            <Icon name="check-circle" size={20} color="#16a34a" />
            <View style={{flex: 1, marginLeft: 12}}>
              <Text style={styles.activeBannerTitle}>Plus Plan is Active</Text>
              <Text style={styles.activeBannerSub}>
                {subscription!.bidsRemaining} bids remaining · Expires {expiryDate}
              </Text>
            </View>
          </View>
        )}

        {/* Billing Cycle Toggle — hidden when already on Plus */}
        {!isOnPlus && (
          <View style={styles.toggleRow}>
            <View style={styles.toggleContainer}>
              <TouchableOpacity
                style={[styles.toggleBtn, billingCycle === 'monthly' && styles.toggleBtnActive]}
                onPress={() => setBillingCycle('monthly')}>
                <Text style={[styles.toggleBtnText, billingCycle === 'monthly' && styles.toggleBtnTextActive]}>
                  Monthly
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.toggleBtn, billingCycle === 'yearly' && styles.toggleBtnActive]}
                onPress={() => setBillingCycle('yearly')}>
                <Text style={[styles.toggleBtnText, billingCycle === 'yearly' && styles.toggleBtnTextActive]}>
                  Yearly{' '}
                  <Text style={styles.saveBadge}>SAVE 17%</Text>
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Plan Cards — one column on phones, side by side when there is room */}
        <View style={styles.plansGrid}>
        {plans.map((plan: Plan) => {
          const isCurrentPlan = plan.planKey === 'basic' ? !isOnPlus : isOnPlus;
          const accent = plan.accentColor || '#1B365D';
          const pricing = plan.pricing?.[billingCycle];

          return (
            <View
              key={plan.planKey}
              style={[
                styles.planCard,
                isCurrentPlan ? styles.planCardActive : plan.planKey === 'plus' ? styles.planCardPlus : styles.planCardDefault,
              ]}>
              {/* Accent top bar */}
              <View style={[styles.planCardBar, {backgroundColor: isCurrentPlan ? '#22c55e' : accent}]} />

              {/* Current / Popular badge */}
              {(plan.popular || isCurrentPlan) && (
                <View style={[styles.planBadge, {backgroundColor: isCurrentPlan ? '#dcfce7' : Colors.accent}]}>
                  <Text style={[styles.planBadgeText, {color: isCurrentPlan ? '#16a34a' : Colors.white}]}>
                    {isCurrentPlan ? 'Current Plan' : 'Most Popular'}
                  </Text>
                </View>
              )}

              <View style={styles.planCardBody}>
                {/* Icon + Name row */}
                <View style={[styles.planNameRow, (plan.popular || isCurrentPlan) && styles.planNameRowWithBadge]}>
                  <View style={[styles.planIcon, {backgroundColor: accent}]}>
                    <Icon name={plan.planKey === 'plus' ? 'star' : 'zap'} size={18} color={Colors.white} />
                  </View>
                  <View style={{flex: 1, minWidth: 0}}>
                    <Text style={styles.planName}>{plan.label} Plan</Text>
                    <Text style={styles.planBillingLabel}>
                      {plan.isFree ? 'Free forever' : billingCycle === 'yearly' ? 'Billed yearly' : 'Billed monthly'}
                    </Text>
                  </View>
                </View>

                {/* Price */}
                <View style={styles.priceRow}>
                  {plan.isFree ? (
                    <Text style={[styles.price, {color: accent}]}>Free</Text>
                  ) : pricing ? (
                    <>
                      <Text style={[styles.price, {color: accent}]}>${pricing.amountUSD}</Text>
                      <Text style={styles.pricePeriod}>/ {billingCycle === 'yearly' ? 'year' : 'month'}</Text>
                    </>
                  ) : null}
                </View>
                {pricing && billingCycle === 'yearly' && !plan.isFree && (
                  <Text style={styles.yearlyNote}>
                    ≈ ${Math.round(pricing.amountUSD / 12)}/month · Best value
                  </Text>
                )}

                {/* Bids highlight pill */}
                <View style={[styles.bidsPill, {backgroundColor: accent + '18'}]}>
                  <Text style={[styles.bidsPillText, {color: accent}]}>
                    <BidIcon size={13} color={accent} /> {plan.isFree
                      ? `${plan.bonusBids ?? 20} signup bonus + ${plan.monthlyBids ?? 10} bids/month`
                      : pricing
                      ? `${pricing.bids} bids / ${billingCycle === 'yearly' ? 'year' : 'month'}`
                      : ''}
                  </Text>
                </View>

                {/* Features list */}
                <View style={styles.featuresList}>
                  {(plan.features || []).map((f, i) => (
                    <View key={i} style={styles.featureRow}>
                      <View style={[styles.featureCheck, {backgroundColor: accent + '22'}]}>
                        <Icon name="check" size={10} color={accent} />
                      </View>
                      <Text style={styles.featureText}>{f}</Text>
                    </View>
                  ))}
                </View>

                {/* CTA Button */}
                {isCurrentPlan ? (
                  <View style={styles.currentPlanBtn}>
                    <Text style={styles.currentPlanBtnText}>Your Current Plan</Text>
                  </View>
                ) : plan.planKey === 'plus' ? (
                  <TouchableOpacity
                    style={[styles.upgradeBtn, paying && styles.upgradeBtnDisabled]}
                    onPress={handleUpgradePlus}
                    disabled={paying}>
                    {paying ? (
                      <ActivityIndicator size="small" color={Colors.white} />
                    ) : (
                      <Text style={styles.upgradeBtnText}>
                        Upgrade to Plus — ${selectedPricing?.amountUSD ?? ''} / {billingCycle === 'yearly' ? 'yr' : 'mo'}
                      </Text>
                    )}
                  </TouchableOpacity>
                ) : (
                  <View style={styles.freePlanBtn}>
                    <Text style={styles.freePlanBtnText}>Free — No payment needed</Text>
                  </View>
                )}
              </View>
            </View>
          );
        })}
        </View>

        {/* Error / Success messages */}
        {(errorMsg || queryError) ? (
          <View style={styles.errorBox}>
            <Icon name="alert-circle" size={16} color="#dc2626" />
            <Text style={styles.errorText}>{errorMsg || queryError}</Text>
          </View>
        ) : null}
        {successMsg ? (
          <View style={styles.successBox}>
            <Icon name="check-circle" size={16} color="#16a34a" />
            <Text style={styles.successText}>{successMsg}</Text>
          </View>
        ) : null}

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
  pageSub: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, textAlign: 'center', marginBottom: 4},

  // Active Plus banner
  activeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: BorderRadius.xl,
  },
  activeBannerTitle: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: '#15803d'},
  activeBannerSub: {fontFamily: Fonts.family, fontSize: Typography.xs, color: '#16a34a', marginTop: 2},

  // Billing toggle
  toggleRow: {alignItems: 'center'},
  toggleContainer: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: BorderRadius.xl,
    padding: 4,
  },
  toggleBtn: {paddingHorizontal: 16, paddingVertical: 8, minHeight: 44, justifyContent: 'center', borderRadius: BorderRadius.lg},
  toggleBtnActive: {backgroundColor: Colors.white, ...Shadows.sm},
  toggleBtnText: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.textMuted},
  toggleBtnTextActive: {color: '#1B365D'},
  saveBadge: {fontFamily: Fonts.family, fontSize: 10, color: '#16a34a', fontWeight: Typography.bold},

  // Plan cards
  plansGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md},
  planCard: {
    flexGrow: 1,
    flexBasis: 300,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
    borderWidth: 2,
    backgroundColor: Colors.white,
    ...Shadows.sm,
  },
  planCardDefault: {borderColor: Colors.gray200},
  planCardActive: {borderColor: '#4ade80'},
  planCardPlus: {borderColor: Colors.accent},
  planCardBar: {height: 6},

  planBadge: {
    position: 'absolute',
    top: 16,
    right: 16,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    zIndex: 1,
  },
  planBadgeText: {fontFamily: Fonts.family, fontSize: 11, fontWeight: Typography.bold},

  planCardBody: {padding: Spacing.lg},

  planNameRow: {flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12},
  // Keeps the plan name clear of the absolute "Current / Popular" badge.
  planNameRowWithBadge: {paddingRight: 112},
  planIcon: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.lg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  planName: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.bold, color: Colors.text},
  planBillingLabel: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted, marginTop: 2},

  priceRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 4, marginBottom: 4},
  price: {fontFamily: Fonts.family, fontSize: 30, fontWeight: Typography.bold},
  pricePeriod: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted},
  yearlyNote: {fontFamily: Fonts.family, fontSize: Typography.xs, color: '#16a34a', fontWeight: Typography.semibold, marginBottom: 8},

  bidsPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BorderRadius.lg,
    marginBottom: 16,
  },
  bidsPillText: {fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.semibold},

  featuresList: {gap: 8, marginBottom: 20},
  featureRow: {flexDirection: 'row', alignItems: 'flex-start', gap: 8},
  featureCheck: {
    width: 16,
    height: 16,
    borderRadius: BorderRadius.full,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 1,
    flexShrink: 0,
  },
  featureText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textSecondary, flex: 1, lineHeight: 18},

  currentPlanBtn: {
    paddingVertical: 12,
    paddingHorizontal: Spacing.sm,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: BorderRadius.lg,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    alignItems: 'center',
  },
  currentPlanBtnText: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: '#16a34a'},

  upgradeBtn: {
    paddingVertical: 14,
    paddingHorizontal: Spacing.sm,
    minHeight: 48,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  upgradeBtnDisabled: {opacity: 0.6},
  upgradeBtnText: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.bold, color: Colors.white},

  freePlanBtn: {
    paddingVertical: 12,
    paddingHorizontal: Spacing.sm,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: BorderRadius.lg,
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#f1f5f9',
    alignItems: 'center',
  },
  freePlanBtnText: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.textMuted},

  // Messages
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
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    backgroundColor: '#f0fdf4',
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  successText: {fontFamily: Fonts.family, fontSize: Typography.sm, color: '#15803d', flex: 1},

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

/** Agency mode: agency plans and bids are bought on the website. */
export default function FreelancerPlansScreen() {
  const agency = useAgencyMode();
  if (agency) return <AgencyPurchaseOnWebsite title="Agency Plans" path="/freelancer-plans" />;
  return <FreelancerPlansScreenInner />;
}

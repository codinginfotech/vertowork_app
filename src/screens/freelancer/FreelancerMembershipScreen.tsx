/**
 * FreelancerMembershipScreen
 * Mirrors web's /freelancer-membership page: Buy Bids flow
 * - Displays Bids Balance card
 * - Fetches bids catalog (packs) from /api/freelancer/membership/catalog
 * - Renders pack cards with prices in INR, Best Value badges, etc.
 * - Integration with RazorpayCheckout for native package payment
 * - Verifies payments via /api/freelancer/membership/verify
 * - Shows how bids work and details
 */
import React, {useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  Platform,
  KeyboardAvoidingView,
  useWindowDimensions,
} from 'react-native';

import {SafeAreaView} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import {useQueryClient} from '@tanstack/react-query';
// @ts-ignore
import RazorpayCheckout from 'react-native-razorpay';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {useGetFreelancerMembershipStatus} from '../../hooks/useProfile';
import {
  useGetFreelancerMembershipCatalog,
  useCreateFreelancerMembershipOrder,
  useVerifyFreelancerMembershipPayment,
} from '../../hooks/usePayment';
import {useAuthStore} from '../../store/authStore';
import {SkeletonCard, SkeletonText, SkeletonBox} from '../../components/common/SkeletonLoader';

import {useAgencyMode} from '../../hooks/useAccount';
import {AgencyPurchaseOnWebsite} from '../../components/agency/AgencyGates';
import ScreenHeader from '../../components/common/ScreenHeader';
import { apiErrorMessage, razorpayErrorMessage } from '../../utils/errors';

function FreelancerMembershipScreenInner() {
  const {width} = useWindowDimensions();
  const isWide = width >= 600;
  const queryClient = useQueryClient();
  const {user} = useAuthStore();

  const [customBidsCount, setCustomBidsCount] = useState<number>(30);
  const [inputText, setInputText] = useState<string>('30');
  const [buying, setBuying] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // Status and Catalog queries
  const {
    data: statusData,
    isLoading: isStatusLoading,
    refetch: refetchStatus,
  } = useGetFreelancerMembershipStatus();

  const {
    data: catalogData,
    isLoading: isCatalogLoading,
    refetch: refetchCatalog,
  } = useGetFreelancerMembershipCatalog();

  const createOrder = useCreateFreelancerMembershipOrder();
  const verifyPayment = useVerifyFreelancerMembershipPayment();

  const bidsRemaining =
    statusData?.bidsRemaining ??
    statusData?.subscription?.bitsRemaining ??
    null;

  const bidsTotal =
    statusData?.bidsTotal ??
    statusData?.subscription?.bitsTotal ??
    null;

  const monthlyAmount = catalogData?.monthlyAmount ?? 25;
  const monthlyBids = catalogData?.monthlyBids ?? 30;
  const exchangeRate = catalogData?.exchangeRate ?? 83;

  const costPerBidUSD = monthlyAmount / monthlyBids;
  const calculatedUSD = costPerBidUSD * customBidsCount;
  const calculatedINR = Math.round(calculatedUSD * exchangeRate);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refetchStatus(), refetchCatalog()]);
    setRefreshing(false);
  };

  const handleTextChange = (text: string) => {
    // Only allow positive integers
    const cleanText = text.replace(/[^0-9]/g, '');
    const val = parseInt(cleanText, 10);
    if (!isNaN(val) && val >= 1) {
      // Same cap as the website (max 10000); keep the input in step with it.
      const capped = Math.min(10000, val);
      setInputText(String(capped));
      setCustomBidsCount(capped);
    } else {
      setInputText(cleanText);
      setCustomBidsCount(0);
    }
  };

  const handleSelectQuickBids = (bids: number) => {
    setCustomBidsCount(bids);
    setInputText(String(bids));
  };

  // Razorpay Custom Bid Purchase Flow
  const handleBuyCustomBids = async () => {
    if (customBidsCount <= 0) {
      setErrorMsg('Please enter a valid number of bids (minimum 1).');
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setBuying(true);

    try {
      // 1. Create order on backend using custom count
      const orderData = await createOrder.mutateAsync(customBidsCount);
      if (!orderData.success) throw new Error(orderData.message);

      // 2. Open Razorpay native checkout
      const options = {
        key: orderData.keyId,
        amount: String(orderData.amount),
        currency: 'INR',
        order_id: orderData.orderId,
        name: 'VertoWork',
        description: `Purchase ${customBidsCount} Custom Bids`,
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
          bidsCount: customBidsCount,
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

      setSuccessMsg(
        `🎉 ${customBidsCount} Bids added successfully! Your new balance: ${
          verifyData.bidsRemaining ?? verifyData.subscription?.bitsRemaining ?? ''
        } Bids`
      );

      // Refetch membership status & plans/invoices to update UI automatically
      await Promise.all([
        refetchStatus(),
        queryClient.invalidateQueries({queryKey: ['freelancerPlans']}),
      ]);
    } catch (e: any) {
      // Includes a dismissed checkout ("Payment was cancelled. No money was taken.").
      setErrorMsg(razorpayErrorMessage(e, 'Payment failed. Please try again.'));
    } finally {
      setBuying(false);
    }
  };

  const isLoading = isStatusLoading || isCatalogLoading;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScreenHeader title="Buy Custom Bids" applyTopInset={false} />

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, isWide && styles.wideContent]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accent} />
        }>
        
        {/* Intro */}
        <View style={styles.introContainer}>
          <View style={styles.introEmojiContainer}>
            <Text style={styles.introEmoji}>🪙</Text>
          </View>
          <Text style={styles.introTitle}>Custom Bid Calculator</Text>
          <Text style={styles.introSub}>
            Choose exactly how many bids you want. Get instant balance updates, valid forever.
          </Text>
        </View>

        {/* Current Balance Card */}
        <View style={styles.balanceCard}>
          <View style={styles.balanceRow}>
            <Text style={styles.balanceLabel}>Your Current Bids Balance</Text>
            <Text style={styles.balanceValue}>
              {bidsRemaining !== null ? bidsRemaining : '—'}
              <Text style={styles.balanceSub}> remaining</Text>
            </Text>
          </View>
          <Text style={styles.balanceFooter}>
            1 Bid = 1 proposal submission · Bids never expire
          </Text>
        </View>

        {/* Success / Error Banners */}
        {!!successMsg && (
          <View style={styles.successBox}>
            <Icon name="check-circle" size={16} color="#16a34a" />
            <Text style={styles.successText}>{successMsg}</Text>
          </View>
        )}
        {!!errorMsg && (
          <View style={styles.errorBox}>
            <Icon name="alert-circle" size={16} color="#dc2626" />
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        )}

        {/* Calculator Section */}
        {isLoading ? (
          <View style={{gap: 16}}>
            <SkeletonCard>
              <SkeletonText width="40%" height={16} />
              <SkeletonText width="60%" height={12} style={{marginTop: 8}} />
              <SkeletonBox width="100%" height={80} style={{marginTop: 12}} />
            </SkeletonCard>
          </View>
        ) : (
          <View style={styles.calcCard}>
            <View style={styles.calcHeader}>
              <Text style={styles.calcTitle}>Bid Calculator</Text>
              <View style={styles.refBadge}>
                <Icon name="info" size={10} color={Colors.textSecondary} />
                <Text style={styles.refText}>Ref: {monthlyBids} Bids = ${monthlyAmount}</Text>
              </View>
            </View>

            {/* Numeric TextInput */}
            <Text style={styles.inputLabel}>Enter Quantity</Text>
            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.textInput}
                keyboardType="number-pad"
                value={inputText}
                onChangeText={handleTextChange}
                placeholder="0"
                placeholderTextColor={Colors.textMuted}
              />
              <Text style={styles.inputSuffix}>Bids</Text>
            </View>

            {/* Quick chips */}
            <Text style={styles.inputLabel}>Quick Select</Text>
            <View style={styles.chipsRow}>
              {[10, 30, 50, 100, 200, 500].map((bids) => (
                <TouchableOpacity
                  key={bids}
                  onPress={() => handleSelectQuickBids(bids)}
                  style={[
                    styles.chip,
                    customBidsCount === bids ? styles.chipActive : styles.chipInactive,
                  ]}>
                  <Text
                    style={[
                      styles.chipText,
                      customBidsCount === bids ? styles.chipTextActive : styles.chipTextInactive,
                    ]}>
                    {bids} Bids
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* Summary & Checkout Card (Navy Premium) */}
        {!isLoading && (
          <View style={styles.summaryCard}>
            <View style={styles.summaryHeader}>
              <Icon name="shopping-cart" size={18} color={Colors.accent} />
              <Text style={styles.summaryTitle}>Order Summary</Text>
            </View>

            <View style={styles.summaryDetails}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Bids Purchased</Text>
                <Text style={styles.summaryValueHighlighted}>{customBidsCount}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Unit Cost (USD)</Text>
                <Text style={styles.summaryValue}>${costPerBidUSD.toFixed(3)} / bid</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Subtotal (USD)</Text>
                <Text style={styles.summaryValue}>${calculatedUSD.toFixed(2)}</Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Exchange Rate</Text>
                <Text style={styles.summaryValue}>1 USD = ₹{exchangeRate} INR</Text>
              </View>
            </View>

            {/* Total box */}
            <View style={styles.totalBox}>
              <Text style={styles.totalLabel}>Total Amount</Text>
              <View style={styles.totalPriceRow}>
                <Text style={styles.totalPrice}>₹{calculatedINR.toLocaleString('en-IN')}</Text>
                <Text style={styles.totalCurrency}> INR</Text>
              </View>
              <Text style={styles.totalSubText}>Includes dynamic currency conversion</Text>
            </View>

            {/* Buy button */}
            <TouchableOpacity
              style={[
                styles.checkoutBtn,
                (buying || customBidsCount <= 0) && styles.checkoutBtnDisabled,
              ]}
              onPress={handleBuyCustomBids}
              disabled={buying || customBidsCount <= 0}>
              {buying ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.checkoutBtnText}>Buy {customBidsCount} Bids Now</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* How it works */}
        <View style={styles.infoSection}>
          <View style={styles.infoSectionHeader}>
            <Icon name="zap" size={16} color="#FF6B35" />
            <Text style={styles.infoSectionTitle}>How Bids Work</Text>
          </View>

          <View style={styles.stepsContainer}>
            {[
              {step: '1', title: 'Select Quantity', desc: 'Choose exactly how many bids you want to purchase. No fixed plans.'},
              {step: '2', title: 'Apply to Jobs', desc: 'Each proposal submission uses 1 Bid from your balance.'},
              {step: '3', title: 'Bids Never Expire', desc: 'Your Bids stay in your wallet indefinitely. No recurring costs.'},
            ].map(item => (
              <View key={item.step} style={styles.stepRow}>
                <View style={styles.stepBadge}>
                  <Text style={styles.stepBadgeText}>{item.step}</Text>
                </View>
                <View style={styles.stepContent}>
                  <Text style={styles.stepTitle}>{item.title}</Text>
                  <Text style={styles.stepDesc}>{item.desc}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        <Text style={styles.secureText}>
          Secure payment via Razorpay · UPI, Cards, Net Banking, EMI accepted
        </Text>

        <View style={{height: 40}} />
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.primaryLight},
  flex: {flex: 1},
  wideContent: {width: '100%', maxWidth: 720, alignSelf: 'center'},
  content: {padding: Spacing.lg, gap: Spacing.md},

  // Intro
  introContainer: {
    alignItems: 'center',
    marginVertical: Spacing.sm,
  },
  introEmojiContainer: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: '#FF6B35',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.md,
    ...Shadows.sm,
  },
  introEmoji: {fontFamily: Fonts.family, fontSize: 28},
  introTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.xl,
    fontWeight: Typography.bold,
    color: '#1B365D',
    marginBottom: 4,
  },
  introSub: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
  },

  // Balance Card
  balanceCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.gray200,
    ...Shadows.sm,
    marginVertical: Spacing.xs,
  },
  balanceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
    paddingBottom: Spacing.md,
    marginBottom: Spacing.sm,
  },
  balanceLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.textSecondary,
    flexShrink: 1,
  },
  balanceValue: {
    fontFamily: Fonts.family,
    fontSize: Typography.xl,
    fontWeight: Typography.bold,
    color: '#1B365D',
  },
  balanceSub: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.regular,
    color: Colors.textMuted,
  },
  balanceFooter: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textMuted,
  },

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

  // Calculator Card
  calcCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.gray200,
    ...Shadows.sm,
  },
  calcHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  calcTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  refBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.gray100,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  refText: {
    fontFamily: Fonts.family,
    fontSize: 10,
    color: Colors.textSecondary,
    fontWeight: Typography.medium,
  },
  inputLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
    marginTop: Spacing.sm,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.inputBg,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.md,
  },
  textInput: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.text,
    paddingVertical: 10,
    minHeight: 48,
  },
  inputSuffix: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.textSecondary,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 44,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  chipInactive: {
    backgroundColor: Colors.white,
    borderColor: Colors.gray200,
  },
  chipText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
  },
  chipTextActive: {
    color: Colors.white,
  },
  chipTextInactive: {
    color: Colors.text,
  },

  // Summary Card (Navy)
  summaryCard: {
    backgroundColor: Colors.accentNavy,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    gap: Spacing.md,
    ...Shadows.md,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  summaryTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.white,
  },
  summaryDetails: {
    gap: 10,
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: 'rgba(255,255,255,0.6)',
    flexShrink: 1,
  },
  summaryValue: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.white,
    fontWeight: Typography.medium,
  },
  summaryValueHighlighted: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    color: Colors.accent,
    fontWeight: Typography.bold,
  },
  summaryDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginVertical: Spacing.xs,
  },
  totalBox: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: BorderRadius.lg,
    padding: 12,
    marginTop: 4,
  },
  totalLabel: {
    fontFamily: Fonts.family,
    fontSize: 10,
    color: 'rgba(255,255,255,0.5)',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  totalPriceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
  },
  totalPrice: {
    fontFamily: Fonts.family,
    fontSize: Typography.xl,
    fontWeight: Typography.extrabold,
    color: Colors.accent,
  },
  totalCurrency: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: 'rgba(255,255,255,0.6)',
  },
  totalSubText: {
    fontFamily: Fonts.family,
    fontSize: 9,
    color: 'rgba(255,255,255,0.3)',
    marginTop: 2,
  },
  checkoutBtn: {
    backgroundColor: Colors.accent,
    borderRadius: BorderRadius.lg,
    paddingVertical: 14,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.sm,
    ...Shadows.accent,
  },
  checkoutBtnDisabled: {
    opacity: 0.5,
  },
  checkoutBtnText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
  },

  // How it works
  infoSection: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    marginTop: Spacing.md,
  },
  infoSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Spacing.md,
  },
  infoSectionTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  stepsContainer: {
    gap: Spacing.md,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  stepBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FF6B3518',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 2,
  },
  stepBadgeText: {
    color: '#FF6B35',
    fontFamily: Fonts.family,
    fontWeight: Typography.bold,
    fontSize: 12,
  },
  stepContent: {
    flex: 1,
  },
  stepTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
    marginBottom: 2,
  },
  stepDesc: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    lineHeight: 16,
  },
  secureText: {
    textAlign: 'center',
    fontFamily: Fonts.family,
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: Spacing.lg,
  },
});

/** Agency mode: agency plans and bids are bought on the website. */
export default function FreelancerMembershipScreen() {
  const agency = useAgencyMode();
  if (agency) return <AgencyPurchaseOnWebsite title="Buy Bids for Your Agency" path="/freelancer-membership" />;
  return <FreelancerMembershipScreenInner />;
}

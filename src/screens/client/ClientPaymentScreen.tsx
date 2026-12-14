import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import ClientHeader from '../../components/common/ClientHeader';
import { useRoute, useNavigation, useFocusEffect } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import {
  useCreateJobPaymentOrder,
  useVerifyJobPayment,
  usePayJobFromWallet,
} from '../../hooks/useProfile';
import { getWalletStatus, deleteClientDraft } from '../../api/profileApi';
import axiosInstance from '../../api/axiosInstance';
import RazorpayCheckout from 'react-native-razorpay';
import { useAuthStore } from '../../store/authStore';
import { centeredContent } from './responsiveLayout';
import { apiErrorMessage, razorpayErrorMessage } from '../../utils/errors';

const round2 = (n: number) => Math.round(n * 100) / 100;
const inr = (n: number) =>
  `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function ClientPaymentScreen() {
  const route = useRoute<any>();
  const navigation = useNavigation<any>();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const { jobPayload, budget, paymentOption, draftId } = route.params || {};

  const [loading, setLoading] = useState(false);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [walletError, setWalletError] = useState(false);
  // Card payment captured by Razorpay but not yet confirmed by the server.
  const [awaitingVerify, setAwaitingVerify] = useState(false);

  // Pay Now: /payment/create inserts a job on every call, so the order (and its
  // job) is created once per screen and reused when the client retries after a
  // cancelled or failed checkout. Razorpay accepts further attempts on an order.
  const orderRef = useRef<any>(null);
  const checkoutRef = useRef<any>(null);
  const doneRef = useRef(false);
  // Wallet: the server replays a repeated key instead of charging twice.
  const walletKeyRef = useRef(`job-wallet-${Date.now()}-${Math.random().toString(36).slice(2)}`);

  const createOrder = useCreateJobPaymentOrder();
  const verifyPayment = useVerifyJobPayment();
  const payWallet = usePayJobFromWallet();

  // Same amounts the server charges (jobs.routes.js / razorpay-payment.controller):
  // budget + 2% platform fee now, or nothing now with Pay Later.
  const budgetNum = Number(budget) || 0;
  const platformFee = round2(budgetNum * 0.02);
  const fundedTotal = round2(budgetNum + platformFee);
  const isPayLater = paymentOption === 'pay_later';
  const totalNow = isPayLater ? 0 : fundedTotal;

  const fetchWallet = useCallback(async () => {
    setWalletError(false);
    try {
      const res = await getWalletStatus();
      setWalletBalance(Number(res.balance) || 0);
    } catch (err) {
      console.log('Error fetching wallet balance:', err);
      setWalletError(true);
    }
  }, []);

  // Refresh on focus too, so the balance is current after a wallet top-up.
  useFocusEffect(
    useCallback(() => {
      if (paymentOption === 'pay_wallet') {
        fetchWallet();
      }
    }, [paymentOption, fetchWallet]),
  );

  const walletShort = walletBalance !== null && Math.round(walletBalance * 100) < Math.round(fundedTotal * 100);

  // The draft was only a safety net; once the real job exists, remove it so it
  // does not linger in the client's drafts list.
  const cleanupDraft = async () => {
    if (!draftId) return;
    try {
      await deleteClientDraft(draftId);
    } catch (err) {
      console.log('[ClientPayment] Draft cleanup skipped:', err);
    }
    queryClient.invalidateQueries({ queryKey: ['client-drafts'] });
  };

  const goToCurrentJobs = () => navigation.navigate('ClientHome', { screen: 'Current' });

  const handlePayNow = async () => {
    if (loading || doneRef.current) return;
    setLoading(true);
    try {
      if (!checkoutRef.current) {
        // 1. Create the job + Razorpay order once (website contract: the
        //    endpoint creates the job from the payload and returns its id).
        if (!orderRef.current) {
          const created = await createOrder.mutateAsync(jobPayload);
          if (!created?.orderId) {
            throw new Error(created?.message || 'Failed to create payment order');
          }
          orderRef.current = created;
        }
        const orderData = orderRef.current;

        // 2. Configure Razorpay checkout from the real response fields.
        const options: any = {
          key: orderData.razorpayKeyId,
          amount: String(orderData.amountInPaise),
          currency: orderData.currency || 'INR',
          order_id: orderData.orderId,
          name: 'VertoWork - Job Posting',
          description: `Job: ${jobPayload?.title} | Budget: ₹${orderData.jobBudget} + ₹${Number(
            orderData.platformCommission || 0,
          ).toFixed(2)} commission`,
          prefill: {
            name: orderData.clientName || user?.name || '',
            email: orderData.clientEmail || user?.email || '',
          },
          theme: { color: '#FF6B35' },
        };

        // 3. Open RazorpayCheckout
        checkoutRef.current = await RazorpayCheckout.open(options);
      }

      // 4. Verify transaction against the job the order created. A captured
      //    payment is kept, so a failed verify is retried without paying again.
      const response = checkoutRef.current;
      try {
        await verifyPayment.mutateAsync({
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature,
          jobId: orderRef.current.jobId,
        });
      } catch (verifyErr: any) {
        const status = verifyErr?.status;
        const message = apiErrorMessage(verifyErr, '');
        // 409 "Payment already processed": an earlier verify went through.
        if (!(status === 409 && /already processed/i.test(message || ''))) {
          setAwaitingVerify(true);
          Alert.alert(
            'Payment Verification Failed',
            `${message || 'Payment verification failed.'} Contact support with payment ID: ${response.razorpay_payment_id}`,
          );
          return;
        }
      }

      doneRef.current = true;
      checkoutRef.current = null;
      setAwaitingVerify(false);
      await cleanupDraft();

      Alert.alert('Payment Verified! 🎉', 'Job posted and funded. Freelancers can start applying.', [
        { text: 'View Jobs', onPress: goToCurrentJobs }
      ]);

    } catch (err: any) {
      console.log('Payment checkout failure:', err);
      Alert.alert('Payment Failed', razorpayErrorMessage(err, 'Transaction could not be completed.'));
    } finally {
      setLoading(false);
    }
  };

  const handlePayWallet = async () => {
    if (loading || doneRef.current) return;
    if (walletBalance === null || walletShort) {
      Alert.alert('Insufficient Balance', 'Please top up your wallet or select a different payment option.');
      return;
    }

    setLoading(true);
    try {
      // Creates the job AND debits the wallet in one call.
      await payWallet.mutateAsync({ ...jobPayload, idempotencyKey: walletKeyRef.current });
      doneRef.current = true;
      await cleanupDraft();
      Alert.alert('Paid! 🎉', 'Job posted and funded from your wallet. Freelancers can start applying.', [
        { text: 'View Jobs', onPress: goToCurrentJobs }
      ]);
    } catch (err: any) {
      Alert.alert('Wallet Error', apiErrorMessage(err, 'Transaction failed.'));
      fetchWallet();
    } finally {
      setLoading(false);
    }
  };

  // Website (post-page handlePostJob): Pay Later posts to /api/jobs with
  // payLater:true and the server publishes the job right away, nothing charged.
  const handlePayLaterConfirm = async () => {
    if (loading || doneRef.current) return;
    setLoading(true);
    try {
      await axiosInstance.post('/api/jobs', {
        ...jobPayload,
        // Category and subcategory come from the wizard (same list as the website).
        subCategory: jobPayload?.subCategory,
        freelancerSource: jobPayload?.freelancerSource || 'any',
        jobVisibility: jobPayload?.jobVisibility || 'public',
        payLater: true,
      });
      doneRef.current = true;
      queryClient.invalidateQueries({ queryKey: ['current-jobs-clients'] });
      queryClient.invalidateQueries({ queryKey: ['open-client-jobs'] });
      await cleanupDraft();
      Alert.alert('Job Published', 'Your job post is now active. Funding can be completed in chat later.', [
        { text: 'Ok', onPress: goToCurrentJobs }
      ]);
    } catch (err: any) {
      Alert.alert('Error', apiErrorMessage(err, 'Failed to post job. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ClientHeader title="Process Payment" showBack={true} showMenu={false} />

      <ScrollView contentContainerStyle={[styles.scrollContent, centeredContent]} showsVerticalScrollIndicator={false}>
        {/* Order Details Card */}
        <View style={styles.orderCard}>
          <Text style={styles.sectionTitle}>Payment Summary</Text>
          <View style={styles.divider} />

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Job Budget{isPayLater ? ' (Deferred to Assignment)' : ''}</Text>
            <Text style={[styles.detailVal, isPayLater && styles.deferredVal]}>{inr(budgetNum)}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Platform Fee (2%){isPayLater ? ' (Deferred)' : ''}</Text>
            <Text style={[styles.detailVal, isPayLater && styles.deferredVal]}>{inr(platformFee)}</Text>
          </View>
          {isPayLater && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Due at Assignment (Escrow Deposit)</Text>
              <Text style={styles.detailVal}>{inr(fundedTotal)}</Text>
            </View>
          )}
          <View style={styles.divider} />
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Payable Now</Text>
            <Text style={styles.totalVal} numberOfLines={1}>{inr(totalNow)}</Text>
          </View>
        </View>

        {paymentOption === 'pay_now' && (
          <View style={styles.contentBlock}>
            <Icon name="credit-card" size={48} color={Colors.accent} style={styles.statusIcon} />
            <Text style={styles.statusTitle}>Secure Escrow Funding</Text>
            <Text style={styles.statusDesc}>
              Funding ensures freelancers are guaranteed payout on contract milestone approval. Funds remain protected in platform escrow.
            </Text>

            <TouchableOpacity style={styles.primaryBtn} onPress={handlePayNow} disabled={loading}>
              {loading ? (
                <ActivityIndicator size="small" color={Colors.white} />
              ) : (
                <>
                  <Text style={styles.primaryBtnText} numberOfLines={2}>
                    {awaitingVerify ? 'Retry Payment Verification' : 'Fund Milestone Contract'}
                  </Text>
                  <Icon name="shield" size={16} color={Colors.white} />
                </>
              )}
            </TouchableOpacity>
          </View>
        )}

        {paymentOption === 'pay_later' && (
          <View style={styles.contentBlock}>
            <Icon name="clock" size={48} color={Colors.accentNavy} style={styles.statusIcon} />
            <Text style={styles.statusTitle}>Post Now, Fund Later</Text>
            <Text style={styles.statusDesc}>
              Your job will be listed immediately. You will be requested to fund this contract before you can assign a freelancer inside the workspace chat.
            </Text>

            <TouchableOpacity style={styles.primaryBtn} onPress={handlePayLaterConfirm} disabled={loading}>
              {loading ? (
                <ActivityIndicator size="small" color={Colors.white} />
              ) : (
                <>
                  <Text style={styles.primaryBtnText} numberOfLines={2}>Complete & Post Job</Text>
                  <Icon name="check" size={16} color={Colors.white} />
                </>
              )}
            </TouchableOpacity>
          </View>
        )}

        {paymentOption === 'pay_wallet' && (
          <View style={styles.contentBlock}>
            <Icon name="credit-card" size={48} color={Colors.accent} style={styles.statusIcon} />
            <Text style={styles.statusTitle}>Wallet Transaction</Text>
            <Text style={styles.statusDesc}>
              Funding from your platform account balance. This instantly completes the post.
            </Text>

            <View style={styles.walletCard}>
              <Text style={styles.walletLabel}>Available Balance</Text>
              <Text style={styles.walletVal} numberOfLines={1} adjustsFontSizeToFit>
                {walletBalance !== null ? inr(walletBalance) : walletError ? '—' : 'Loading...'}
              </Text>
            </View>

            {walletError && walletBalance === null ? (
              <View style={styles.insufficientBlock}>
                <Text style={styles.insufficientText}>Couldn't load your wallet balance.</Text>
                <TouchableOpacity style={styles.topUpBtn} onPress={fetchWallet}>
                  <Text style={styles.topUpBtnText}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : walletShort ? (
              <View style={styles.insufficientBlock}>
                <Text style={styles.insufficientText}>Insufficient Wallet Funds</Text>
                <TouchableOpacity
                  style={styles.topUpBtn}
                  onPress={() => navigation.navigate('ClientWallet')}>
                  <Text style={styles.topUpBtnText}>Top-up Wallet</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={handlePayWallet}
                disabled={loading || walletBalance === null}>
                {loading ? (
                  <ActivityIndicator size="small" color={Colors.white} />
                ) : (
                  <>
                    <Text style={styles.primaryBtnText} numberOfLines={2}>Confirm Wallet Payment</Text>
                    <Icon name="arrow-right" size={16} color={Colors.white} />
                  </>
                )}
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}


const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  scrollContent: {
    padding: Spacing.lg,
  },
  orderCard: {
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.xl,
  },
  sectionTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
    marginBottom: Spacing.sm,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.gray200,
    marginVertical: Spacing.md,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  detailLabel: {
    flexShrink: 1,
    marginRight: Spacing.sm,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },
  detailVal: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  deferredVal: {
    color: Colors.textMuted,
    textDecorationLine: 'line-through',
  },
  totalRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    flexShrink: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
  },
  totalVal: {
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.accent,
  },
  contentBlock: {
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
  },
  statusIcon: {
    marginBottom: Spacing.md,
  },
  statusTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
    marginBottom: Spacing.sm,
  },
  statusDesc: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: Spacing.xl,
  },
  primaryBtn: {
    width: '100%',
    minHeight: 50,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.accent,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.sm,
    ...Shadows.sm,
  },
  primaryBtnText: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.semibold,
    color: Colors.white,
  },
  walletCard: {
    width: '100%',
    backgroundColor: Colors.accentNavyGlow,
    borderWidth: 1,
    borderColor: Colors.accentNavy + '20',
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  walletLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.accentNavy,
  },
  walletVal: {
    fontFamily: Fonts.family,
    fontSize: Typography.xl,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
    marginTop: Spacing.xs,
  },
  insufficientBlock: {
    width: '100%',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  insufficientText: {
    textAlign: 'center',
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.error,
    fontWeight: Typography.semibold,
  },
  topUpBtn: {
    width: '100%',
    minHeight: 50,
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
    borderColor: Colors.accentNavy,
    justifyContent: 'center',
    alignItems: 'center',
  },
  topUpBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
  },
});

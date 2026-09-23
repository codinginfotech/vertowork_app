import React, { useState, useEffect } from 'react';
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
import { useRoute, useNavigation } from '@react-navigation/native';
import {
  useCreateJobPaymentOrder,
  useVerifyJobPayment,
  usePayJobFromWallet,
  useGetJobPaymentStatus,
} from '../../hooks/useProfile';
import { getWalletStatus, deleteClientDraft } from '../../api/profileApi';
import RazorpayCheckout from 'react-native-razorpay';
import { useAuthStore } from '../../store/authStore';

export default function ClientPaymentScreen() {
  const route = useRoute<any>();
  const navigation = useNavigation<any>();
  const { user } = useAuthStore();
  const { jobPayload, budget, paymentOption, draftId } = route.params || {};

  const [loading, setLoading] = useState(false);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);

  const createOrder = useCreateJobPaymentOrder();
  const verifyPayment = useVerifyJobPayment();
  const payWallet = usePayJobFromWallet();
  const { data: statusData } = useGetJobPaymentStatus();

  useEffect(() => {
    if (paymentOption === 'pay_wallet') {
      fetchWallet();
    }
  }, [paymentOption]);

  const fetchWallet = async () => {
    try {
      const res = await getWalletStatus();
      setWalletBalance(res.balance || 0);
    } catch (err) {
      console.log('Error fetching wallet balance:', err);
    }
  };

  // The draft was only a safety net; once the payment endpoint has created the
  // real job, remove it so it does not linger in the client's drafts list.
  const cleanupDraft = async () => {
    if (!draftId) return;
    try {
      await deleteClientDraft(draftId);
    } catch (err) {
      console.log('[ClientPayment] Draft cleanup skipped:', err);
    }
  };

  const handlePayNow = async () => {
    setLoading(true);
    try {
      // 1. Create the job + Razorpay order in one call (website contract:
      //    the endpoint creates the job from the payload and returns its id).
      const orderData = await createOrder.mutateAsync(jobPayload);
      if (!orderData?.success && !orderData?.orderId) {
        throw new Error(orderData?.message || 'Failed to create payment order');
      }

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
      const response = await RazorpayCheckout.open(options);

      // 4. Verify transaction against the job the order created.
      await verifyPayment.mutateAsync({
        razorpay_order_id: response.razorpay_order_id,
        razorpay_payment_id: response.razorpay_payment_id,
        razorpay_signature: response.razorpay_signature,
        jobId: orderData.jobId,
      });

      await cleanupDraft();

      Alert.alert('Payment Verified! 🎉', 'Your milestone budget has been funded successfully.', [
        { text: 'View Jobs', onPress: () => navigation.navigate('ClientHome', { screen: 'Current' }) }
      ]);

    } catch (err: any) {
      console.log('Payment checkout failure:', err);
      Alert.alert('Payment Failed', err?.description || err?.response?.data?.message || 'Transaction could not be completed.');
    } finally {
      setLoading(false);
    }
  };

  const handlePayWallet = async () => {
    if (walletBalance === null || walletBalance < budget) {
      Alert.alert('Insufficient Balance', 'Please top up your wallet or select a different payment option.');
      return;
    }

    setLoading(true);
    try {
      // Creates the job AND debits the wallet in one call.
      await payWallet.mutateAsync(jobPayload);
      await cleanupDraft();
      Alert.alert('Paid! 🎉', 'Job funded successfully using platform wallet.', [
        { text: 'View Jobs', onPress: () => navigation.navigate('ClientHome', { screen: 'Current' }) }
      ]);
    } catch (err: any) {
      Alert.alert('Wallet Error', err?.response?.data?.message || 'Transaction failed.');
    } finally {
      setLoading(false);
    }
  };

  const handlePayLaterConfirm = () => {
    Alert.alert('Job Published', 'Your job post is now active. Funding can be completed in chat later.', [
      { text: 'Ok', onPress: () => navigation.navigate('ClientHome', { screen: 'Current' }) }
    ]);
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ClientHeader title="Process Payment" showBack={true} showMenu={false} />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Order Details Card */}
        <View style={styles.orderCard}>
          <Text style={styles.sectionTitle}>Milestone Escrow Summary</Text>
          <View style={styles.divider} />
          
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Contract Budget</Text>
            <Text style={styles.detailVal}>₹{Number(budget || 0).toLocaleString('en-IN')}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Platform Escrow Fee</Text>
            <Text style={styles.detailVal}>$0.00</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Due</Text>
            <Text style={styles.totalVal}>₹{Number(budget || 0).toLocaleString('en-IN')}</Text>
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
                  <Text style={styles.primaryBtnText}>Fund Milestone Contract</Text>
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

            <TouchableOpacity style={styles.primaryBtn} onPress={handlePayLaterConfirm}>
              <Text style={styles.primaryBtnText}>Complete & Post Job</Text>
              <Icon name="check" size={16} color={Colors.white} />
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
              <Text style={styles.walletVal}>
                {walletBalance !== null ? `$${walletBalance}` : 'Loading...'}
              </Text>
            </View>

            {walletBalance !== null && walletBalance < budget ? (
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
                    <Text style={styles.primaryBtnText}>Confirm Wallet Payment</Text>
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
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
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
    height: 50,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.accent,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.sm,
    ...Shadows.sm,
  },
  primaryBtnText: {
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
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.error,
    fontWeight: Typography.semibold,
  },
  topUpBtn: {
    width: '100%',
    height: 50,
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

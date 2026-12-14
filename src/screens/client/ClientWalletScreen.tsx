import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  FlatList,
  ActivityIndicator,
  Alert,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import ClientHeader from '../../components/common/ClientHeader';
import {
  getWalletStatus,
  getWalletTransactions,
  createWalletOrder,
  verifyWalletPayment,
} from '../../api/profileApi';
import RazorpayCheckout from 'react-native-razorpay';
import { useAuthStore } from '../../store/authStore';
import { SkeletonCard, SkeletonText, SkeletonBox } from '../../components/common/SkeletonLoader';
import { centeredContent } from './responsiveLayout';
import { apiErrorMessage, razorpayErrorMessage } from '../../utils/errors';

export default function ClientWalletScreen() {
  const { user } = useAuthStore();
  const [balance, setBalance] = useState<number | null>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [txLoading, setTxLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'credit' | 'debit'>('all');
  const [loadError, setLoadError] = useState(false);

  const [topUpModalVisible, setTopUpModalVisible] = useState(false);
  const [amount, setAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchData();
  }, [filter]);

  const fetchData = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const balanceRes = await getWalletStatus();
      setBalance(balanceRes.balance || 0);

      const txRes = await getWalletTransactions(filter, 50, 'client');
      setTransactions(txRes.transactions || []);
    } catch (err) {
      console.log('Error fetching wallet details:', err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  const handleTopUp = async () => {
    const numAmt = parseFloat(amount);
    if (isNaN(numAmt) || numAmt < 1) {
      // Same floor as the website ("Minimum top-up: ₹1") and the server.
      Alert.alert('Invalid Amount', 'Amount must be at least ₹1');
      return;
    }

    setSubmitting(true);
    try {
      // 1. Create top-up order on server
      const orderData = await createWalletOrder(numAmt);

      // 2. Build Razorpay checkout config
      const options: any = {
        key: orderData.keyId,
        amount: String(orderData.amount),
        currency: 'INR',
        order_id: orderData.orderId,
        name: 'VertoWork',
        description: 'Wallet Balance Top-up',
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
        },
        theme: { color: '#FF6B35' },
      };

      // 3. Launch Razorpay native checkout
      const checkoutRes = await RazorpayCheckout.open(options);

      // 4. Verify transaction. The card has already been charged here, so a
      //    failure must give the user the payment ID to quote to support.
      try {
        await verifyWalletPayment({
          razorpay_order_id: checkoutRes.razorpay_order_id,
          razorpay_payment_id: checkoutRes.razorpay_payment_id,
          razorpay_signature: checkoutRes.razorpay_signature,
          amount: numAmt,
          paymentMethod: 'razorpay',
        });
      } catch (verifyErr: any) {
        Alert.alert(
          'Payment Verification Failed',
          `${apiErrorMessage(verifyErr, 'Payment verification failed.')} Contact support with payment ID: ${checkoutRes.razorpay_payment_id}`,
        );
        fetchData();
        return;
      }

      Alert.alert('Top Up Successful! 🎉', `₹${numAmt.toLocaleString()} has been added to your wallet.`);
      setAmount('');
      setTopUpModalVisible(false);
      fetchData();

    } catch (err: any) {
      console.log('Wallet top up error:', err);
      Alert.alert('Transaction Failed', razorpayErrorMessage(err, 'Top up could not be completed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const renderTransaction = ({ item }: { item: any }) => {
    const isCredit = item.type === 'credit';
    const txColor = isCredit ? Colors.success : Colors.error;
    const txSymbol = isCredit ? '+' : '-';

    return (
      <View style={styles.txItem}>
        <View style={styles.txInfoCol}>
          <Text style={styles.txTitle} numberOfLines={2}>{item.description || (isCredit ? 'Fund Added' : 'Payment Debited')}</Text>
          <Text style={styles.txDate}>
            {item.createdAt ? new Date(item.createdAt).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            }) : ''}
          </Text>
        </View>
        <Text style={[styles.txAmount, { color: txColor }]}>
          {txSymbol}₹{Math.abs(item.amount).toLocaleString('en-IN')}
        </Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ClientHeader title="My Wallet" showBack={true} showMenu={false} />

      {loading && balance === null ? (
        <View style={[{padding: Spacing.lg}, centeredContent]}>
          {/* Shimmer Wallet Card */}
          <SkeletonCard style={{backgroundColor: Colors.accentNavy, height: 180}}>
            <SkeletonBox width="30%" height={14} style={{backgroundColor: 'rgba(255,255,255,0.15)'}} />
            <SkeletonBox width="60%" height={32} style={{marginTop: 12, backgroundColor: 'rgba(255,255,255,0.2)'}} />
            <SkeletonBox width={120} height={38} borderRadius={BorderRadius.lg} style={{marginTop: 20, backgroundColor: 'rgba(255,255,255,0.15)'}} />
          </SkeletonCard>

          {/* Shimmer Transactions Section */}
          <SkeletonBox width="45%" height={18} style={{marginTop: 24, marginBottom: 12}} />
          {[1, 2, 3].map(i => (
            <SkeletonCard key={i} style={{marginBottom: Spacing.md}}>
              <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <View style={{flex: 1}}>
                  <SkeletonBox width="70%" height={14} />
                  <SkeletonBox width="40%" height={10} style={{marginTop: 6}} />
                </View>
                <SkeletonBox width={60} height={20} borderRadius={BorderRadius.xs} />
              </View>
            </SkeletonCard>
          ))}
        </View>
      ) : (
        <View style={[styles.flex, centeredContent]}>
          {/* Balance Widget */}
          <View style={styles.balanceWidget}>
            <Text style={styles.balanceLabel}>Total Balance</Text>
            <Text style={styles.balanceVal} numberOfLines={1} adjustsFontSizeToFit>
              {balance !== null ? `₹${balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
            </Text>

            <TouchableOpacity style={styles.addMoneyBtn} onPress={() => setTopUpModalVisible(true)}>
              <Icon name="plus" size={16} color={Colors.white} />
              <Text style={styles.addMoneyText}>Add Money</Text>
            </TouchableOpacity>
          </View>

          {/* Transactions section header */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Transactions</Text>

            {/* Filter Pill Tabs */}
            <View style={styles.filtersRow}>
              {(['all', 'credit', 'debit'] as const).map(f => (
                <TouchableOpacity
                  key={f}
                  style={[styles.filterChip, filter === f && styles.filterChipActive]}
                  hitSlop={{ top: 6, bottom: 6 }}
                  onPress={() => setFilter(f)}>
                  <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>
                    {f.charAt(0).toUpperCase() + f.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Transaction List */}
          {transactions.length === 0 ? (
            <FlatList
              data={[]}
              renderItem={null}
              ListEmptyComponent={
                loadError ? (
                  <View style={styles.emptyState}>
                    <Icon name="alert-circle" size={40} color={Colors.gray300} />
                    <Text style={styles.emptyText}>Couldn't load your wallet.</Text>
                    <TouchableOpacity onPress={fetchData} style={styles.retryBtn}>
                      <Text style={[styles.emptyText, { color: Colors.accent }]}>Try again</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.emptyState}>
                    <Icon name="file-text" size={40} color={Colors.gray300} />
                    <Text style={styles.emptyText}>No transaction history found.</Text>
                  </View>
                )
              }
            />
          ) : (
            <FlatList
              data={transactions}
              keyExtractor={(item) => (item._id || item.id).toString()}
              renderItem={renderTransaction}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
            />
          )}
        </View>
      )}

      {/* Top up modal */}
      <Modal
        visible={topUpModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => { if (!submitting) setTopUpModalVisible(false); }}>
        <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Money to Wallet</Text>
              <TouchableOpacity
                onPress={() => setTopUpModalVisible(false)}
                disabled={submitting}
                style={styles.closeBtn}
                accessibilityRole="button"
                accessibilityLabel="Close">
                <Icon name="x" size={20} color={Colors.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <Text style={styles.inputLabel}>Enter Amount (INR)</Text>
              <View style={styles.inputBox}>
                <Text style={styles.dollarSign}>₹</Text>
                <TextInput
                  placeholder="e.g. 50"
                  placeholderTextColor={Colors.textMuted}
                  keyboardType="numeric"
                  value={amount}
                  onChangeText={setAmount}
                  style={styles.modalInput}
                />
              </View>

              <TouchableOpacity style={styles.modalPrimaryBtn} onPress={handleTopUp} disabled={submitting}>
                {submitting ? (
                  <ActivityIndicator size="small" color={Colors.white} />
                ) : (
                  <>
                    <Text style={styles.modalPrimaryBtnText}>Proceed to Recharge</Text>
                    <Icon name="arrow-right" size={16} color={Colors.white} />
                  </>
                )}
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
  flex: {
    flex: 1,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  balanceWidget: {
    backgroundColor: Colors.accentNavy,
    margin: Spacing.base,
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    alignItems: 'center',
    ...Shadows.md,
  },
  balanceLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: 'rgba(255, 255, 255, 0.7)',
    textTransform: 'uppercase',
  },
  balanceVal: {
    fontFamily: Fonts.family,
    fontSize: Typography['4xl'],
    fontWeight: Typography.bold,
    color: Colors.white,
    marginTop: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  retryBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -Spacing.sm,
  },
  addMoneyBtn: {
    minHeight: 44,
    backgroundColor: Colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.xl,
    paddingVertical: 12,
    borderRadius: BorderRadius.full,
    ...Shadows.sm,
  },
  addMoneyText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
    color: Colors.white,
  },
  sectionHeader: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderColor: Colors.gray100,
  },
  sectionTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
    marginBottom: Spacing.sm,
  },
  filtersRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  filterChip: {
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.gray200,
  },
  filterChipActive: {
    backgroundColor: Colors.accentGlow,
    borderColor: Colors.accent,
  },
  filterText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
  },
  filterTextActive: {
    color: Colors.accent,
    fontFamily: Fonts.family,
    fontWeight: Typography.bold,
  },
  listContent: {
    paddingHorizontal: Spacing.base,
  },
  txItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderColor: Colors.gray100,
  },
  txInfoCol: {
    flex: 1,
    minWidth: 0,
    marginRight: Spacing.sm,
  },
  txTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
  },
  txDate: {
    fontFamily: Fonts.family,
    fontSize: 10,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  txAmount: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 80,
    gap: Spacing.sm,
  },
  emptyText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textMuted,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: BorderRadius['2xl'],
    borderTopRightRadius: BorderRadius['2xl'],
    padding: Spacing.lg,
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
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
  },
  modalBody: {
    paddingVertical: Spacing.lg,
  },
  inputLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.primaryLight,
    marginBottom: Spacing.lg,
  },
  dollarSign: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
  },
  modalInput: {
    flex: 1,
    height: 48,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    paddingLeft: Spacing.xs,
  },
  modalPrimaryBtn: {
    minHeight: 48,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.accent,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  modalPrimaryBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
    color: Colors.white,
  },
});

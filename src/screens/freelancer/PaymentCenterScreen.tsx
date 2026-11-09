/**
 * PaymentCenterScreen
 * Mirrors web project's /payment-center page exactly.
 * 
 * 3 tabs: Overview | Transactions | Wallet
 * - Overview: Earnings stats + recent activity
 * - Transactions: Filtered list (All/In/Out) + summary chips + share CSV
 * - Wallet: Balance sub-tabs (Balance / Add Money / History) with Razorpay
 * 
 * Same business rules:
 * - Pending/pending_completion transactions filtered out of display
 * - Add money: ₹1 minimum, quick amounts ₹500/1000/2000/5000
 * - Card fee: 1.5%, all others free
 * - Same category icon/label mapping
 */
import React, {useState, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Share,
  useWindowDimensions,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import {useNavigation, useRoute, RouteProp} from '@react-navigation/native';
// @ts-ignore
import RazorpayCheckout from 'react-native-razorpay';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {
  useWalletBalance,
  useWalletStats,
  useWalletTransactions,
  useCreateWalletOrder,
  useVerifyWalletPayment,
  useEarningsDashboard,
  type WalletTransaction,
} from '../../hooks/usePayment';
import {useAuthStore} from '../../store/authStore';
import {useActiveAgency, useBusinessPages} from '../../hooks/useAccount';
import ClientSpendingSummary from '../../components/account/ClientSpendingSummary';
import type {MainStackParamList} from '../../navigation/AppNavigator';
import {SkeletonJobList, SkeletonCard} from '../../components/common/SkeletonLoader';

// ── Constants (matching web exactly) ──────────────────────────
const QUICK_AMOUNTS = [500, 1000, 2000, 5000];

const ADD_METHODS = [
  {id: 'upi', label: 'UPI', icon: 'smartphone', desc: 'PhonePe / GPay / Paytm', fee: '0%'},
  {id: 'netbank', label: 'Net Banking', icon: 'credit-card', desc: 'All major banks', fee: '0%'},
  {id: 'card', label: 'Card', icon: 'credit-card', desc: 'Visa / Mastercard', fee: '1.5%'},
  {id: 'razorpay', label: 'Razorpay', icon: 'zap', desc: 'Secured by Razorpay', fee: '0%'},
];

const STATUS_CONFIG: Record<string, {color: string; bg: string; label: string}> = {
  completed: {color: '#059669', bg: '#d1fae5', label: 'Completed'},
  pending: {color: '#d97706', bg: '#fef3c7', label: 'Pending'},
  failed: {color: '#dc2626', bg: '#fee2e2', label: 'Failed'},
  pending_completion: {color: '#d97706', bg: '#fef3c7', label: 'Pending'},
};

// Category icon mapping (Feather equivalents of HeroIcons)
const getCategoryIcon = (category?: string): string => {
  switch (category) {
    case 'topup': return 'trending-up';
    case 'withdrawal': return 'trending-down';
    case 'escrow_deposit': return 'lock';
    case 'milestone_release': return 'check-circle';
    case 'platform_fee': return 'percent';
    case 'escrow_refund': return 'refresh-cw';
    default: return 'briefcase';
  }
};

const getCategoryLabel = (category?: string): string => {
  switch (category) {
    case 'escrow_deposit': return 'Funds Secured';
    case 'milestone_release': return 'Payment Released';
    case 'platform_fee': return 'Platform Fee';
    case 'escrow_refund': return 'Refund';
    case 'topup': return 'Top-up';
    case 'withdrawal': return 'Withdrawal';
    default: return '';
  }
};

const formatDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric'}) : '';

// ── Main Tabs ──────────────────────────────────────────────────
type MainTab = 'overview' | 'transactions' | 'wallet' | 'withdraw';
type WalletTab = 'balance' | 'add' | 'history';
type TxFilter = 'all' | 'credit' | 'debit';
type EarningsRange = '3months' | '6months' | '1year';

export default function PaymentCenterScreen() {
  const {width} = useWindowDimensions();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<MainStackParamList, 'PaymentCenter'>>();
  const {user} = useAuthStore();

  // Honour the tab requested by the caller (e.g. Settings -> Transactions/Withdrawals)
  const [activeTab, setActiveTab] = useState<MainTab>(route.params?.initialTab ?? 'overview');
  const [walletTab, setWalletTab] = useState<WalletTab>('balance');
  const [txFilter, setTxFilter] = useState<TxFilter>('all');
  const [selectedQuick, setSelectedQuick] = useState<number | null>(null);
  const [customAmount, setCustomAmount] = useState('');
  const [selectedMethod, setSelectedMethod] = useState('upi');
  const [isProcessing, setIsProcessing] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [earningsRange, setEarningsRange] = useState<EarningsRange>('6months');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawMethod, setWithdrawMethod] = useState('bank');

  // Hooks
  const {data: balance = 0, isLoading: balanceLoading, refetch: refetchBalance} = useWalletBalance();
  const {data: stats, isLoading: statsLoading, refetch: refetchStats} = useWalletStats();
  const {
    data: txData,
    isLoading: txLoading,
    refetch: refetchTx,
  } = useWalletTransactions(txFilter);
  const {data: earnings, isLoading: earningsLoading, refetch: refetchEarnings} = useEarningsDashboard();

  // Agency mode: the agency's wallet (needs "View payments page"); it only
  // receives job earnings, so there's no Add Money (website PaymentCenter).
  const {active: agencyMode, agency} = useActiveAgency();
  // Freelancer sign-ups with client accounts also see their client spending.
  const isFreelancerMode = user?.role === 'freelancer';
  const {data: pagesData} = useBusinessPages(isFreelancerMode && !agencyMode);
  const pageCount = pagesData?.businessPages.length ?? 0;
  const hasBusinessPages = isFreelancerMode && !agencyMode && pageCount > 0;
  const [viewMode, setViewMode] = useState<'freelancer' | 'business'>('freelancer');

  const createOrder = useCreateWalletOrder();
  const verifyPayment = useVerifyWalletPayment();

  const transactions = txData?.transactions ?? [];
  const summary = txData?.summary ?? {totalIn: 0, totalOut: 0, net: 0};

  // Amount calc (same as web)
  const finalAmount = selectedQuick ?? (customAmount ? parseFloat(customAmount) : null);
  const method = ADD_METHODS.find(m => m.id === selectedMethod)!;
  const fee = finalAmount && method?.fee !== '0%' ? finalAmount * 0.015 : 0;
  const total = finalAmount ? finalAmount + fee : 0;

  const onRefresh = useCallback(async () => {
    await Promise.all([refetchBalance(), refetchStats(), refetchTx(), refetchEarnings()]);
  }, [refetchBalance, refetchStats, refetchTx, refetchEarnings]);

  // ── Wallet add money (Razorpay) ─────────────────────────────
  const handleAddMoney = async () => {
    if (!finalAmount || finalAmount < 1) return;
    setIsProcessing(true);
    try {
      const orderData = await createOrder.mutateAsync(finalAmount);
      if (!orderData.success) throw new Error(orderData.message);

      // Build Razorpay options — same as web's rzpOptions
      const options: any = {
        key: orderData.keyId,
        amount: String(orderData.amount),
        currency: 'INR',
        order_id: orderData.orderId,
        name: 'VertoWork',
        description: 'Wallet Top-up',
        prefill: {name: user?.name || '', email: user?.email || ''},
        theme: {color: '#1B365D'},
      };

      const response = await RazorpayCheckout.open(options);

      // Verify
      const verifyData = await verifyPayment.mutateAsync({
        razorpay_order_id: response.razorpay_order_id,
        razorpay_payment_id: response.razorpay_payment_id,
        razorpay_signature: response.razorpay_signature,
        amount: finalAmount,
        paymentMethod: selectedMethod,
      });

      if (verifyData.success) {
        setSuccessMsg(`₹${finalAmount.toLocaleString('en-IN')} added to your wallet!`);
        setCustomAmount('');
        setSelectedQuick(null);
        setWalletTab('balance');
        await refetchBalance();
        await refetchTx();
      }
    } catch (e: any) {
      if (e?.code !== 0) {
        Alert.alert('Payment Failed', e?.description || e?.message || 'Please try again.');
      }
    } finally {
      setIsProcessing(false);
    }
  };

  // ── Export transactions as CSV text ─────────────────────────
  const handleExportCSV = async () => {
    const headers = 'Date,Description,Category,Type,Amount (INR),Status\n';
    const rows = transactions.map(tx => {
      const date = formatDate(tx.createdAt || tx.date);
      const desc = `"${tx.description || ''}"`;
      const cat = getCategoryLabel(tx.category);
      const type = tx.type === 'credit' ? 'Money In' : 'Money Out';
      const amt = tx.type === 'credit' ? tx.amount : -tx.amount;
      return `${date},${desc},${cat},${type},${amt},${tx.status}`;
    }).join('\n');
    const csv = '\uFEFF' + headers + rows;
    await Share.share({title: 'Transactions Export', message: csv});
  };

  // ── Render helpers ──────────────────────────────────────────
  const renderTransactionItem = (tx: WalletTransaction, i: number) => {
    const txDate = tx.createdAt || tx.date;
    const txKey = tx._id || tx.id || String(i);
    const catLabel = getCategoryLabel(tx.category);
    const statusConf = STATUS_CONFIG[tx.status] || {color: '#6b7280', bg: '#f3f4f6', label: tx.status};
    return (
      <View key={txKey} style={styles.txItem}>
        <View style={[styles.txIconBox, {backgroundColor: tx.type === 'credit' ? '#d1fae5' : '#fee2e2'}]}>
          <Icon name={getCategoryIcon(tx.category)} size={16} color={tx.type === 'credit' ? '#059669' : '#dc2626'} />
        </View>
        <View style={styles.txInfo}>
          <Text style={styles.txDesc} numberOfLines={1}>{tx.description}</Text>
          {catLabel ? (
            <View style={styles.txCatBadge}>
              <Text style={styles.txCatText}>{catLabel}</Text>
            </View>
          ) : null}
          <Text style={styles.txDate}>{formatDate(txDate)}</Text>
        </View>
        <View style={styles.txRight}>
          <Text style={[styles.txAmount, {color: tx.type === 'credit' ? '#059669' : '#dc2626'}]}>
            {tx.type === 'credit' ? '+' : '-'}₹{tx.amount.toLocaleString('en-IN')}
          </Text>
          <View style={[styles.txStatusBadge, {backgroundColor: statusConf.bg}]}>
            <Text style={[styles.txStatusText, {color: statusConf.color}]}>{statusConf.label}</Text>
          </View>
        </View>
      </View>
    );
  };

  if (agencyMode && agency && !agency.myPermissions.view_payments) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Icon name="arrow-left" size={20} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Payment Center</Text>
          <View style={{width: 36}} />
        </View>
        <View style={{padding: Spacing.xl, alignItems: 'center', gap: Spacing.sm}}>
          <Icon name="lock" size={32} color={Colors.accentNavy} />
          <Text style={[styles.headerTitle, {textAlign: 'center'}]}>No access to {agency.name}'s payments</Text>
          <Text style={{fontFamily: Fonts.family, color: Colors.textSecondary, textAlign: 'center'}}>
            Ask the agency owner or an admin for the “View payments page” permission. Your own earnings are on your freelancer account.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Icon name="arrow-left" size={20} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Payment Center</Text>
        <View style={{width: 36}} />
      </View>

      {/* Main tab bar — 4 equal tabs in one row */}
      <View style={styles.tabBar}>
        {([
          {id: 'overview', label: 'Overview', icon: 'bar-chart-2'},
          {id: 'transactions', label: 'Txns', icon: 'list'},
          {id: 'wallet', label: 'Wallet', icon: 'credit-card'},
          {id: 'withdraw', label: 'Withdraw', icon: 'trending-down'},
        ] as {id: MainTab; label: string; icon: string}[]).map(tab => (
          <TouchableOpacity
            key={tab.id}
            style={[styles.tabBtn, activeTab === tab.id && styles.tabBtnActive]}
            onPress={() => setActiveTab(tab.id)}>
            <Icon name={tab.icon} size={12} color={activeTab === tab.id ? Colors.white : Colors.textMuted} />
            <Text style={[styles.tabBtnText, activeTab === tab.id && styles.tabBtnTextActive]} numberOfLines={1}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={false} onRefresh={onRefresh} tintColor={Colors.accent} />}>

        {/* ════════════════════════════════════════
            TAB 1 — OVERVIEW (Earnings Dashboard)
        ════════════════════════════════════════ */}
        {activeTab === 'overview' && hasBusinessPages && (
          <View style={[styles.walletTabBar, {marginBottom: Spacing.md}]}>
            {([
              {id: 'freelancer', label: 'Freelancer Earnings', icon: 'trending-up'},
              {id: 'business', label: 'Client Account Spending', icon: 'briefcase'},
            ] as const).map(t => (
              <TouchableOpacity
                key={t.id}
                style={[styles.walletTabBtn, viewMode === t.id && styles.walletTabBtnActive]}
                onPress={() => setViewMode(t.id)}>
                <Icon name={t.icon} size={14} color={viewMode === t.id ? '#1B365D' : Colors.textMuted} />
                <Text style={[styles.walletTabText, viewMode === t.id && styles.walletTabTextActive]} numberOfLines={1}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
        {activeTab === 'overview' && hasBusinessPages && viewMode === 'business' && (
          <View style={{gap: Spacing.sm}}>
            <Text style={{fontFamily: Fonts.family, color: Colors.textSecondary, fontSize: Typography.sm}}>
              Spending across {pageCount} client account{pageCount > 1 ? 's' : ''}
            </Text>
            <ClientSpendingSummary />
          </View>
        )}
        {activeTab === 'overview' && (!hasBusinessPages || viewMode === 'freelancer') && (
          <View style={{gap: Spacing.md}}>

            {/* ── Earnings Stats Cards ── */}
            {earningsLoading ? (
              <View style={styles.statsGrid}>
                {[1, 2, 3, 4].map(i => <View key={i} style={styles.statCardSkeleton} />)}
              </View>
            ) : (
              <View style={styles.statsGrid}>
                {[
                  {
                    label: 'Total Earned',
                    value: `₹${((earnings as any)?.totalAdded || 0).toLocaleString('en-IN')}`,
                    icon: 'trending-up',
                    color: '#059669',
                    bg: '#d1fae5',
                  },
                  {
                    label: 'This Month',
                    value: `₹${((earnings as any)?.thisMonthAdded || 0).toLocaleString('en-IN')}`,
                    icon: 'calendar',
                    color: '#1B365D',
                    bg: '#EEF2FF',
                  },
                  {
                    label: 'Active Projects',
                    value: String((earnings as any)?.activeProjectsCount ?? 0),
                    icon: 'briefcase',
                    color: Colors.accent,
                    bg: '#fff7ed',
                  },
                  {
                    label: 'Avg. Project',
                    value: `₹${Math.round((earnings as any)?.avgProjectValue || 0).toLocaleString('en-IN')}`,
                    icon: 'bar-chart-2',
                    color: '#7c3aed',
                    bg: '#ede9fe',
                  },
                ].map(s => (
                  <View key={s.label} style={styles.statCard}>
                    <View style={[styles.statCardIcon, {backgroundColor: s.bg}]}>
                      <Icon name={s.icon} size={18} color={s.color} />
                    </View>
                    <Text style={styles.statCardValue}>{s.value}</Text>
                    <Text style={styles.statCardLabel}>{s.label}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* ── Earnings Trend (Bar Chart) ── */}
            <View style={styles.chartCard}>
              <View style={styles.chartHeader}>
                <Text style={styles.chartTitle}>Earnings Trend</Text>
                <View style={styles.rangeRow}>
                  {(['3months', '6months', '1year'] as EarningsRange[]).map(r => (
                    <TouchableOpacity
                      key={r}
                      style={[styles.rangeBtn, earningsRange === r && styles.rangeBtnActive]}
                      onPress={() => setEarningsRange(r)}>
                      <Text style={[styles.rangeBtnText, earningsRange === r && styles.rangeBtnTextActive]}>
                        {r === '3months' ? '3M' : r === '6months' ? '6M' : '1Y'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Bar chart rendered as native bars */}
              {(() => {
                // Website shape: stats.trend = [{ month: 'Jul 2026', earnings, projects }]
                const monthlyData: {month: string; amount: number}[] = (
                  ((earnings as any)?.trend ?? []) as {month: string; earnings: number}[]
                ).map(t => ({month: t.month, amount: t.earnings ?? 0}));
                const sliceCount = earningsRange === '3months' ? 3 : earningsRange === '6months' ? 6 : 12;
                const sliced = monthlyData.slice(-sliceCount);
                const maxVal = sliced.reduce((m, d) => Math.max(m, d.amount || 0), 1);
                if (sliced.length === 0) {
                  return (
                    <View style={styles.chartEmpty}>
                      <Icon name="bar-chart-2" size={32} color={Colors.gray300} />
                      <Text style={styles.chartEmptyText}>No earnings data yet</Text>
                    </View>
                  );
                }
                return (
                  <View style={styles.barsContainer}>
                    {sliced.map((d, i) => {
                      const pct = maxVal > 0 ? (d.amount || 0) / maxVal : 0;
                      const barH = Math.max(4, Math.round(pct * 100));
                      return (
                        <View key={i} style={styles.barCol}>
                          <Text style={styles.barValue}>
                            {d.amount > 999 ? `₹${Math.round(d.amount / 1000)}k` : `₹${d.amount}`}
                          </Text>
                          <View style={styles.barTrack}>
                            <View style={[styles.barFill, {height: `${barH}%` as any}]} />
                          </View>
                          <Text style={styles.barLabel} numberOfLines={1}>
                            {d.month?.slice(0, 3) ?? ''}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                );
              })()}
            </View>

            {/* ── Quick Actions ── */}
            <View style={styles.quickActionsRow}>
              {!agencyMode && <TouchableOpacity
                style={styles.quickAction}
                onPress={() => { setActiveTab('wallet'); setWalletTab('add'); }}>
                <View style={[styles.quickActionIcon, {backgroundColor: '#eff6ff'}]}>
                  <Icon name="plus-circle" size={22} color="#1B365D" />
                </View>
                <Text style={styles.quickActionTitle}>Add Money</Text>
                <Text style={styles.quickActionSub}>UPI · Card · Net Banking</Text>
              </TouchableOpacity>}
              <TouchableOpacity
                style={styles.quickAction}
                onPress={() => setActiveTab('withdraw')}>
                <View style={[styles.quickActionIcon, {backgroundColor: '#fff7ed'}]}>
                  <Icon name="trending-down" size={22} color={Colors.accent} />
                </View>
                <Text style={styles.quickActionTitle}>Withdraw</Text>
                <Text style={styles.quickActionSub}>Bank · UPI · Card</Text>
              </TouchableOpacity>
            </View>

            {/* ── Recent Activity ── */}
            <View style={styles.recentCard}>
              <View style={styles.recentCardHeader}>
                <Text style={styles.recentCardTitle}>Recent Activity</Text>
                <TouchableOpacity onPress={() => setActiveTab('transactions')}>
                  <Text style={styles.viewAllLink}>View all →</Text>
                </TouchableOpacity>
              </View>
              {txLoading ? (
                <SkeletonJobList count={3} />
              ) : transactions.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyText}>No transactions found</Text>
                </View>
              ) : (
                transactions.slice(0, 4).map((tx, i) => renderTransactionItem(tx, i))
              )}
            </View>
          </View>
        )}

        {/* ════════════════════════════════════════
            TAB 2 — TRANSACTIONS
        ════════════════════════════════════════ */}
        {activeTab === 'transactions' && (
          <View style={{gap: Spacing.md}}>
            {/* Filter pills */}
            <View style={styles.filterRow}>
              {(['all', 'credit', 'debit'] as TxFilter[]).map(f => (
                <TouchableOpacity
                  key={f}
                  style={[styles.filterPill, txFilter === f && styles.filterPillActive]}
                  onPress={() => setTxFilter(f)}>
                  <Text style={[styles.filterPillText, txFilter === f && styles.filterPillTextActive]}>
                    {f === 'all' ? 'All' : f === 'credit' ? '↑ Money In' : '↓ Money Out'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Summary chips */}
            <View style={styles.summaryRow}>
              <View style={styles.summaryChip}>
                <Text style={styles.summaryChipLabel}>Total In</Text>
                <Text style={[styles.summaryChipValue, {color: '#059669'}]}>
                  ₹{summary.totalIn.toLocaleString('en-IN')}
                </Text>
              </View>
              <View style={styles.summaryChip}>
                <Text style={styles.summaryChipLabel}>Total Out</Text>
                <Text style={[styles.summaryChipValue, {color: '#dc2626'}]}>
                  ₹{summary.totalOut.toLocaleString('en-IN')}
                </Text>
              </View>
              <View style={styles.summaryChip}>
                <Text style={styles.summaryChipLabel}>Net</Text>
                <Text style={[styles.summaryChipValue, {color: '#1B365D'}]}>
                  ₹{summary.net.toLocaleString('en-IN')}
                </Text>
              </View>
            </View>

            {/* Transaction list */}
            <View style={styles.txList}>
              {txLoading ? (
                <SkeletonJobList count={5} />
              ) : transactions.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Icon name="clock" size={40} color={Colors.gray300} />
                  <Text style={styles.emptyText}>No transactions found</Text>
                </View>
              ) : (
                transactions.map((tx, i) => renderTransactionItem(tx, i))
              )}
            </View>

            {/* Export */}
            {transactions.length > 0 && (
              <TouchableOpacity style={styles.exportBtn} onPress={handleExportCSV}>
                <Icon name="download" size={16} color={Colors.accent} />
                <Text style={styles.exportBtnText}>Export CSV</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* ════════════════════════════════════════
            TAB 3 — WALLET
        ════════════════════════════════════════ */}
        {activeTab === 'wallet' && (
          <View style={{gap: Spacing.md}}>
            {/* Wallet sub-tabs */}
            <View style={styles.walletTabBar}>
              {([
                {id: 'balance', label: 'Balance', icon: 'credit-card'},
                {id: 'add', label: 'Add Money', icon: 'plus-circle'},
                {id: 'history', label: 'History', icon: 'clock'},
              ] as {id: WalletTab; label: string; icon: string}[]).filter(t => !(agencyMode && t.id === 'add')).map(t => (
                <TouchableOpacity
                  key={t.id}
                  style={[styles.walletTabBtn, walletTab === t.id && styles.walletTabBtnActive]}
                  onPress={() => setWalletTab(t.id)}>
                  <Icon
                    name={t.icon}
                    size={14}
                    color={walletTab === t.id ? '#1B365D' : Colors.textMuted}
                  />
                  <Text style={[styles.walletTabText, walletTab === t.id && styles.walletTabTextActive]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* ── Balance Tab ── */}
            {walletTab === 'balance' && (
              <View style={{gap: Spacing.md}}>
                <View style={styles.balanceCard}>
                  <View style={styles.balanceCardBg} />
                  <View style={styles.walletIconRow}>
                    <View style={styles.walletIconBox}>
                      <Icon name="credit-card" size={16} color={Colors.white} />
                    </View>
                    <Text style={styles.walletIconLabel}>Total Wallet Balance</Text>
                  </View>
                  {balanceLoading ? (
                    <View style={styles.balanceSkeleton} />
                  ) : (
                    <Text style={styles.balanceAmount}>
                      ₹{(balance as number).toLocaleString('en-IN')}
                    </Text>
                  )}
                  <Text style={styles.balanceCardSub}>Available for withdrawal or project payments</Text>
                  <View style={styles.balanceStatsRow}>
                    {statsLoading ? (
                      [1, 2, 3].map(i => <View key={i} style={styles.statSkeletonBox} />)
                    ) : (
                      [
                        {label: 'This Month', value: `₹${((stats?.thisMonthAdded) || 0).toLocaleString('en-IN')}`},
                        {label: 'Total Earned', value: `₹${((stats?.totalAdded) || 0).toLocaleString('en-IN')}`},
                        {label: 'Total Spent', value: `₹${((stats?.totalSpent) || 0).toLocaleString('en-IN')}`},
                      ].map(s => (
                        <View key={s.label} style={styles.balanceStat}>
                          <Text style={styles.balanceStatLabel}>{s.label}</Text>
                          <Text style={styles.balanceStatValue}>{s.value}</Text>
                        </View>
                      ))
                    )}
                  </View>
                </View>

                {/* Quick actions */}
                <View style={styles.quickActionsRow}>
                  {!agencyMode && <TouchableOpacity style={styles.quickAction} onPress={() => setWalletTab('add')}>
                    <View style={[styles.quickActionIcon, {backgroundColor: '#eff6ff'}]}>
                      <Icon name="plus-circle" size={22} color="#1B365D" />
                    </View>
                    <Text style={styles.quickActionTitle}>Add Money</Text>
                    <Text style={styles.quickActionSub}>UPI · Card · Net Banking</Text>
                  </TouchableOpacity>}
                  <TouchableOpacity style={styles.quickAction} onPress={() => setWalletTab('history')}>
                    <View style={[styles.quickActionIcon, {backgroundColor: '#fff7ed'}]}>
                      <Icon name="clock" size={22} color={Colors.accent} />
                    </View>
                    <Text style={styles.quickActionTitle}>History</Text>
                    <Text style={styles.quickActionSub}>View all activity</Text>
                  </TouchableOpacity>
                </View>

                {/* Recent 4 transactions */}
                <View style={styles.recentCard}>
                  <View style={styles.recentCardHeader}>
                    <Text style={styles.recentCardTitle}>Recent Activity</Text>
                    <TouchableOpacity onPress={() => setWalletTab('history')}>
                      <Text style={styles.viewAllLink}>View all →</Text>
                    </TouchableOpacity>
                  </View>
                  {txLoading ? (
                    <SkeletonJobList count={3} />
                  ) : transactions.length === 0 ? (
                    <View style={styles.emptyBox}>
                      <Text style={styles.emptyText}>No transactions found</Text>
                    </View>
                  ) : (
                    transactions.slice(0, 4).map((tx, i) => renderTransactionItem(tx, i))
                  )}
                </View>
              </View>
            )}

            {/* ── Add Money Tab ── */}
            {!agencyMode && walletTab === 'add' && (
              <View style={{gap: Spacing.md}}>
                {/* Quick amounts */}
                <View style={styles.addCard}>
                  <Text style={styles.addCardTitle}>Enter Amount</Text>
                  <View style={styles.quickAmountsGrid}>
                    {QUICK_AMOUNTS.map(amt => (
                      <TouchableOpacity
                        key={amt}
                        style={[styles.quickAmountBtn, selectedQuick === amt && styles.quickAmountBtnActive]}
                        onPress={() => {
                          setSelectedQuick(amt === selectedQuick ? null : amt);
                          setCustomAmount('');
                        }}>
                        <Text style={[styles.quickAmountText, selectedQuick === amt && styles.quickAmountTextActive]}>
                          ₹{amt.toLocaleString('en-IN')}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <View style={styles.customInputRow}>
                    <Text style={styles.currencySymbol}>₹</Text>
                    <TextInput
                      style={styles.customInput}
                      value={customAmount}
                      onChangeText={v => {setCustomAmount(v); setSelectedQuick(null);}}
                      placeholder="Enter custom amount"
                      keyboardType="numeric"
                      placeholderTextColor={Colors.textMuted}
                    />
                  </View>
                  <Text style={styles.minNote}>Minimum top-up: ₹1</Text>
                </View>

                {/* Payment method */}
                <View style={styles.addCard}>
                  <Text style={styles.addCardTitle}>Payment Method</Text>
                  <View style={{gap: 10}}>
                    {ADD_METHODS.map(m => (
                      <TouchableOpacity
                        key={m.id}
                        style={[styles.methodBtn, selectedMethod === m.id && styles.methodBtnActive]}
                        onPress={() => setSelectedMethod(m.id)}>
                        <View style={[styles.methodBtnIcon, {backgroundColor: selectedMethod === m.id ? '#1B365D' : '#f7fafc'}]}>
                          <Icon name={m.icon} size={18} color={selectedMethod === m.id ? Colors.white : Colors.textMuted} />
                        </View>
                        <View style={{flex: 1}}>
                          <Text style={styles.methodBtnLabel}>{m.label}</Text>
                          <Text style={styles.methodBtnDesc}>{m.desc}</Text>
                        </View>
                        <View style={{alignItems: 'flex-end'}}>
                          <Text style={styles.methodBtnFee}>{m.fee} fee</Text>
                          <Text style={styles.methodBtnTime}>Instant</Text>
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                {/* Order Summary */}
                <View style={styles.addCard}>
                  <Text style={styles.addCardTitle}>Order Summary</Text>
                  <View style={styles.currentBalanceRow}>
                    <View style={styles.currentBalanceIcon}>
                      <Icon name="credit-card" size={18} color={Colors.white} />
                    </View>
                    <View>
                      <Text style={styles.currentBalanceLabel}>Current Balance</Text>
                      <Text style={styles.currentBalanceValue}>₹{(balance as number).toLocaleString('en-IN')}</Text>
                    </View>
                  </View>
                  <View style={{gap: 8, marginBottom: 12}}>
                    <View style={styles.summaryLine}>
                      <Text style={styles.summaryLineLabel}>Amount to add</Text>
                      <Text style={styles.summaryLineValue}>{finalAmount ? `₹${finalAmount.toLocaleString('en-IN')}` : '—'}</Text>
                    </View>
                    <View style={styles.summaryLine}>
                      <Text style={styles.summaryLineLabel}>Processing fee ({method?.fee})</Text>
                      <Text style={styles.summaryLineValue}>{fee > 0 ? `₹${fee.toFixed(2)}` : 'Free'}</Text>
                    </View>
                    <View style={[styles.summaryLine, styles.summaryLineTotal]}>
                      <Text style={styles.summaryLineTotalLabel}>Total Charged</Text>
                      <Text style={styles.summaryLineTotalValue}>{total > 0 ? `₹${total.toFixed(2)}` : '—'}</Text>
                    </View>
                    {finalAmount ? (
                      <View style={styles.summaryLine}>
                        <Text style={styles.summaryLineLabel}>New Balance</Text>
                        <Text style={[styles.summaryLineValue, {color: '#059669', fontFamily: Fonts.family, fontWeight: Typography.bold}]}>
                          ₹{((balance as number) + finalAmount).toLocaleString('en-IN')}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {successMsg ? (
                    <View style={styles.successBanner}>
                      <Icon name="check-circle" size={16} color="#059669" />
                      <Text style={styles.successBannerText}>{successMsg}</Text>
                    </View>
                  ) : null}

                  <TouchableOpacity
                    style={[styles.addMoneyBtn, (!finalAmount || finalAmount < 1 || isProcessing) && styles.addMoneyBtnDisabled]}
                    onPress={handleAddMoney}
                    disabled={!finalAmount || finalAmount < 1 || isProcessing}>
                    {isProcessing ? (
                      <ActivityIndicator size="small" color={Colors.white} />
                    ) : (
                      <>
                        <Icon name="plus-circle" size={18} color={Colors.white} />
                        <Text style={styles.addMoneyBtnText}>
                          {finalAmount ? `Add ₹${finalAmount.toLocaleString('en-IN')}` : 'Add Money'}
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                  <View style={styles.securedRow}>
                    <Icon name="shield" size={12} color={Colors.textMuted} />
                    <Text style={styles.securedText}>256-bit SSL secured · Powered by Razorpay</Text>
                  </View>
                </View>
              </View>
            )}

            {/* ── History Tab ── */}
            {walletTab === 'history' && (
              <View style={{gap: Spacing.md}}>
                {/* Filter row */}
                <View style={styles.filterRow}>
                  {(['all', 'credit', 'debit'] as TxFilter[]).map(f => (
                    <TouchableOpacity
                      key={f}
                      style={[styles.filterPill, txFilter === f && styles.filterPillActive]}
                      onPress={() => setTxFilter(f)}>
                      <Text style={[styles.filterPillText, txFilter === f && styles.filterPillTextActive]}>
                        {f === 'all' ? 'All' : f === 'credit' ? '↑ Money In' : '↓ Money Out'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Summary chips */}
                <View style={styles.summaryRow}>
                  <View style={styles.summaryChip}>
                    <Text style={styles.summaryChipLabel}>Total In</Text>
                    <Text style={[styles.summaryChipValue, {color: '#059669'}]}>
                      ₹{summary.totalIn.toLocaleString('en-IN')}
                    </Text>
                  </View>
                  <View style={styles.summaryChip}>
                    <Text style={styles.summaryChipLabel}>Total Out</Text>
                    <Text style={[styles.summaryChipValue, {color: '#dc2626'}]}>
                      ₹{summary.totalOut.toLocaleString('en-IN')}
                    </Text>
                  </View>
                  <View style={styles.summaryChip}>
                    <Text style={styles.summaryChipLabel}>Net</Text>
                    <Text style={[styles.summaryChipValue, {color: '#1B365D'}]}>
                      ₹{summary.net.toLocaleString('en-IN')}
                    </Text>
                  </View>
                </View>

                {/* List */}
                <View style={styles.txList}>
                  {txLoading ? (
                    <SkeletonJobList count={5} />
                  ) : transactions.length === 0 ? (
                    <View style={styles.emptyBox}>
                      <Icon name="clock" size={40} color={Colors.gray300} />
                      <Text style={styles.emptyText}>No transactions found</Text>
                    </View>
                  ) : (
                    transactions.map((tx, i) => renderTransactionItem(tx, i))
                  )}
                </View>

                {transactions.length > 0 && (
                  <TouchableOpacity style={styles.exportBtn} onPress={handleExportCSV}>
                    <Icon name="download" size={16} color={Colors.accent} />
                    <Text style={styles.exportBtnText}>Export CSV</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>
        )}

        {/* ════════════════════════════════════════
            TAB 4 — WITHDRAW (static)
        ════════════════════════════════════════ */}
        {activeTab === 'withdraw' && (
          <View style={{gap: Spacing.md}}>

            {/* Available balance card */}
            <View style={styles.balanceCard}>
              <View style={styles.balanceCardBg} />
              <Text style={styles.balanceCardLabel}>Available Balance</Text>
              {balanceLoading ? (
                <View style={styles.balanceSkeleton} />
              ) : (
                <Text style={styles.balanceAmount}>
                  ₹{(balance as number).toLocaleString('en-IN')}
                </Text>
              )}
              <Text style={styles.balanceCardSub}>Minimum withdrawal: ₹500</Text>
            </View>

            {/* Withdrawal Amount */}
            <View style={styles.addCard}>
              <Text style={styles.addCardTitle}>Withdrawal Amount</Text>
              <View style={styles.customInputRow}>
                <Text style={styles.currencySymbol}>₹</Text>
                <TextInput
                  style={styles.customInput}
                  value={withdrawAmount}
                  onChangeText={setWithdrawAmount}
                  placeholder="Enter amount"
                  keyboardType="numeric"
                  placeholderTextColor={Colors.textMuted}
                />
              </View>
              <Text style={styles.minNote}>Min ₹500 · Max ₹{(balance as number).toLocaleString('en-IN')}</Text>
            </View>

            {/* Withdrawal Method */}
            <View style={styles.addCard}>
              <Text style={styles.addCardTitle}>Withdrawal Method</Text>
              <View style={{gap: 10}}>
                {[
                  {id: 'bank', icon: 'credit-card', label: 'Bank Transfer', desc: 'Direct to your bank account', fee: '0%', time: '2-3 business days'},
                  {id: 'upi', icon: 'smartphone', label: 'UPI', desc: 'PhonePe / GPay / Paytm', fee: '0%', time: 'Instant'},
                  {id: 'card', icon: 'credit-card', label: 'Debit Card', desc: 'Visa / Mastercard', fee: '1.5%', time: '1-2 business days'},
                ].map(m => (
                  <TouchableOpacity
                    key={m.id}
                    style={[styles.methodBtn, withdrawMethod === m.id && styles.methodBtnActive]}
                    onPress={() => setWithdrawMethod(m.id)}>
                    <View style={[styles.methodBtnIcon, {backgroundColor: withdrawMethod === m.id ? '#1B365D' : '#f7fafc'}]}>
                      <Icon name={m.icon} size={18} color={withdrawMethod === m.id ? Colors.white : Colors.textMuted} />
                    </View>
                    <View style={{flex: 1}}>
                      <Text style={styles.methodBtnLabel}>{m.label}</Text>
                      <Text style={styles.methodBtnDesc}>{m.desc}</Text>
                    </View>
                    <View style={{alignItems: 'flex-end'}}>
                      <Text style={styles.methodBtnFee}>{m.fee} fee</Text>
                      <Text style={styles.methodBtnTime}>{m.time}</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Info note */}
            <View style={styles.withdrawInfoBox}>
              <Icon name="info" size={16} color="#1B365D" />
              <View style={{flex: 1, gap: 4}}>
                <Text style={styles.withdrawInfoTitle}>Withdrawal Information</Text>
                {[
                  'Withdrawals are processed within the specified timeframe',
                  'Fees are deducted from the withdrawal amount',
                  'You will receive a confirmation once processed',
                  'Contact support if funds are not received in time',
                ].map((info, i) => (
                  <Text key={i} style={styles.withdrawInfoText}>• {info}</Text>
                ))}
              </View>
            </View>

            {/* Withdraw button */}
            <TouchableOpacity
              style={[
                styles.addMoneyBtn,
                (!withdrawAmount || parseFloat(withdrawAmount) < 500) && styles.addMoneyBtnDisabled,
              ]}
              disabled={!withdrawAmount || parseFloat(withdrawAmount) < 500}
              onPress={() => Alert.alert('Coming Soon', 'Withdrawal feature will be available soon.')}>
              <Icon name="trending-down" size={18} color={Colors.white} />
              <Text style={styles.addMoneyBtnText}>
                {withdrawAmount ? `Withdraw ₹${parseFloat(withdrawAmount || '0').toLocaleString('en-IN')}` : 'Withdraw Funds'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{height: 40}} />
      </ScrollView>
    </SafeAreaView>
  );
}

const NAVY = '#1B365D';

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.primaryLight},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
  },
  backBtn: {padding: 6},
  headerTitle: {fontFamily: Fonts.family, fontSize: Typography.lg, fontWeight: Typography.bold, color: NAVY},

  scrollContent: {padding: Spacing.lg, gap: Spacing.md},

  // Tab bar — 4 equal compact tabs in one row
  tabBar: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 8,
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primaryLight,
    minWidth: 0,
  },
  tabBtnActive: {backgroundColor: NAVY},
  tabBtnText: {fontFamily: Fonts.family, fontSize: 10, fontWeight: Typography.semibold, color: Colors.textMuted, textAlign: 'center'},
  tabBtnTextActive: {color: Colors.white},

  // Balance card
  balanceCard: {
    borderRadius: 20,
    overflow: 'hidden',
    padding: Spacing.lg,
    backgroundColor: NAVY,
    ...Shadows.md,
  },
  balanceCardBg: {
    position: 'absolute',
    top: -30,
    right: -30,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  walletIconRow: {flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8},
  walletIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  walletIconLabel: {color: 'rgba(255,255,255,0.8)', fontFamily: Fonts.family, fontSize: Typography.sm},
  balanceCardLabel: {color: 'rgba(255,255,255,0.8)', fontFamily: Fonts.family, fontSize: Typography.sm, marginBottom: 4},
  balanceSkeleton: {height: 40, width: 160, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.15)', marginBottom: 8},
  balanceAmount: {
    fontFamily: Fonts.family,
    fontSize: 36,
    fontWeight: Typography.bold,
    color: Colors.white,
    marginBottom: 4,
  },
  balanceCardSub: {color: 'rgba(255,255,255,0.55)', fontFamily: Fonts.family, fontSize: Typography.xs, marginBottom: Spacing.md},
  balanceStatsRow: {flexDirection: 'row', gap: 8},
  balanceStat: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: BorderRadius.md,
    padding: 10,
  },
  balanceStatLabel: {color: 'rgba(255,255,255,0.65)', fontFamily: Fonts.family, fontSize: 10, marginBottom: 2},
  balanceStatValue: {color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.bold, fontSize: Typography.sm},
  statSkeletonBox: {
    flex: 1,
    height: 52,
    borderRadius: BorderRadius.md,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },

  // Quick actions
  quickActionsRow: {flexDirection: 'row', gap: Spacing.md},
  quickAction: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    alignItems: 'flex-start',
    borderWidth: 1,
    borderColor: Colors.gray200,
    gap: 4,
    ...Shadows.sm,
  },
  quickActionIcon: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.lg,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  quickActionTitle: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.text},
  quickActionSub: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted},

  // Recent card
  recentCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.gray200,
    ...Shadows.sm,
  },
  recentCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
  },
  recentCardTitle: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.bold, color: Colors.text},
  viewAllLink: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.accent, fontWeight: Typography.semibold},

  // Transaction items
  txList: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.gray200,
    ...Shadows.sm,
  },
  txItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.primaryLight,
    gap: 12,
  },
  txIconBox: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  txInfo: {flex: 1},
  txDesc: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.medium, color: Colors.text, marginBottom: 2},
  txCatBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#eff6ff',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 100,
    marginBottom: 2,
  },
  txCatText: {fontFamily: Fonts.family, fontSize: 9, color: '#2563eb', fontWeight: Typography.semibold},
  txDate: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted},
  txRight: {alignItems: 'flex-end', gap: 4},
  txAmount: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.bold},
  txStatusBadge: {paddingHorizontal: 8, paddingVertical: 2, borderRadius: 100},
  txStatusText: {fontFamily: Fonts.family, fontSize: 10, fontWeight: Typography.semibold},

  // Filter
  filterRow: {flexDirection: 'row', gap: 8},
  filterPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.gray200,
    alignItems: 'center',
  },
  filterPillActive: {backgroundColor: NAVY, borderColor: NAVY},
  filterPillText: {fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.semibold, color: Colors.textMuted},
  filterPillTextActive: {color: Colors.white},

  // Summary chips
  summaryRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.gray200,
    ...Shadows.sm,
  },
  summaryChip: {flex: 1, alignItems: 'center'},
  summaryChipLabel: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted, marginBottom: 2},
  summaryChipValue: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.bold},

  // Export
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.gray200,
  },
  exportBtnText: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.accent, fontWeight: Typography.semibold},

  // Wallet sub-tabs
  walletTabBar: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: 4,
    borderWidth: 1,
    borderColor: Colors.gray200,
    gap: 4,
  },
  walletTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
    borderRadius: BorderRadius.lg,
  },
  walletTabBtnActive: {backgroundColor: Colors.primaryLight, borderWidth: 1, borderColor: Colors.gray200},
  walletTabText: {fontFamily: Fonts.family, fontSize: 11, fontWeight: Typography.semibold, color: Colors.textMuted},
  walletTabTextActive: {color: NAVY},

  // Add money
  addCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.gray200,
    ...Shadows.sm,
  },
  addCardTitle: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.bold, color: Colors.text, marginBottom: Spacing.md},
  quickAmountsGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: Spacing.md},
  quickAmountBtn: {
    flex: 1,
    minWidth: '22%',
    paddingVertical: 10,
    borderRadius: BorderRadius.lg,
    borderWidth: 2,
    borderColor: Colors.gray200,
    alignItems: 'center',
  },
  quickAmountBtnActive: {borderColor: NAVY, backgroundColor: NAVY},
  quickAmountText: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.text},
  quickAmountTextActive: {color: Colors.white},
  customInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: 14,
    marginBottom: 6,
  },
  currencySymbol: {fontFamily: Fonts.family, fontSize: Typography.lg, fontWeight: Typography.bold, color: Colors.textMuted, marginRight: 4},
  customInput: {
    flex: 1,
    paddingVertical: 12,
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  minNote: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted},

  methodBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: Spacing.md,
    borderWidth: 2,
    borderColor: Colors.gray200,
    borderRadius: BorderRadius.lg,
  },
  methodBtnActive: {borderColor: NAVY, backgroundColor: '#f0f4ff'},
  methodBtnIcon: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.lg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  methodBtnLabel: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.text},
  methodBtnDesc: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted},
  methodBtnFee: {fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.semibold, color: Colors.text},
  methodBtnTime: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted},

  currentBalanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: Spacing.md,
    backgroundColor: Colors.primaryLight,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.md,
  },
  currentBalanceIcon: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.lg,
    backgroundColor: NAVY,
    justifyContent: 'center',
    alignItems: 'center',
  },
  currentBalanceLabel: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted},
  currentBalanceValue: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.bold, color: Colors.text},

  summaryLine: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  summaryLineLabel: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textMuted},
  summaryLineValue: {fontFamily: Fonts.family, fontSize: Typography.sm, fontWeight: Typography.semibold, color: Colors.text},
  summaryLineTotal: {
    borderTopWidth: 1,
    borderTopColor: Colors.gray200,
    paddingTop: 10,
    marginTop: 4,
  },
  summaryLineTotalLabel: {fontFamily: Fonts.family, fontSize: Typography.base, fontWeight: Typography.bold, color: Colors.text},
  summaryLineTotalValue: {fontFamily: Fonts.family, fontSize: Typography.lg, fontWeight: Typography.bold, color: NAVY},

  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    backgroundColor: '#f0fdf4',
    borderRadius: BorderRadius.lg,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  successBannerText: {fontFamily: Fonts.family, fontSize: Typography.sm, color: '#15803d', flex: 1},

  addMoneyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: BorderRadius.lg,
    backgroundColor: NAVY,
    ...Shadows.sm,
  },
  addMoneyBtnDisabled: {opacity: 0.4},
  addMoneyBtnText: {color: Colors.white, fontFamily: Fonts.family, fontWeight: Typography.bold, fontSize: Typography.base},

  securedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 12,
  },
  securedText: {fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.textMuted},

  // Earnings Dashboard — Stats cards
  statsGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  statCard: {
    width: '48%',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.gray200,
    ...Shadows.sm,
    gap: 6,
  },
  statCardSkeleton: {
    width: '48%',
    height: 90,
    borderRadius: BorderRadius.xl,
    backgroundColor: Colors.gray200,
  },
  statCardIcon: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2,
  },
  statCardValue: {
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: '#1B365D',
  },
  statCardLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textMuted,
    fontWeight: Typography.medium,
  },

  // Bar chart card
  chartCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.gray200,
    ...Shadows.sm,
  },
  chartHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  chartTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: '#1B365D',
  },
  rangeRow: {flexDirection: 'row', gap: 4},
  rangeBtn: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primaryLight,
  },
  rangeBtnActive: {backgroundColor: '#1B365D'},
  rangeBtnText: {fontFamily: Fonts.family, fontSize: 11, fontWeight: Typography.semibold, color: Colors.textMuted},
  rangeBtnTextActive: {color: Colors.white},
  barsContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 130,
    gap: 6,
    paddingTop: 8,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
    gap: 4,
  },
  barValue: {
    fontFamily: Fonts.family,
    fontSize: 8,
    color: Colors.textMuted,
    fontWeight: Typography.semibold,
    textAlign: 'center',
  },
  barTrack: {
    width: '100%',
    flex: 1,
    backgroundColor: Colors.primaryLight,
    borderRadius: 4,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    backgroundColor: '#1B365D',
    borderRadius: 4,
  },
  barLabel: {
    fontFamily: Fonts.family,
    fontSize: 9,
    color: Colors.textMuted,
    fontWeight: Typography.medium,
    textAlign: 'center',
  },
  chartEmpty: {
    height: 130,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  chartEmptyText: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textMuted},

  // Withdraw info
  withdrawInfoBox: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#EEF2FF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#C8D3E8',
  },
  withdrawInfoTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: '#1B365D',
    marginBottom: 4,
  },
  withdrawInfoText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: '#475569',
    lineHeight: 18,
  },

  // Empty
  emptyBox: {alignItems: 'center', paddingVertical: 32, gap: 8},
  emptyText: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textMuted},
});

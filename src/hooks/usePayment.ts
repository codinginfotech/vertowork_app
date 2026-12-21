/**
 * VertoWork Mobile — Payment Hooks
 * Payment center, wallet and withdrawals as on the website. Plans and bids are
 * read-only: Google Play requires its own billing for digital goods, so the app
 * must not sell them or point to where they are sold.
 */
import {useQuery, useMutation, useQueryClient} from '@tanstack/react-query';
import {
  getFreelancerPlansAndInvoices,
  getWalletStatus,
  getWalletStats,
  getWalletTransactions,
  createWalletOrder,
  verifyWalletPayment,
  getEarningsDashboard,
  getWithdrawalOverview,
  addPayoutMethod,
  setPrimaryPayoutMethod,
  deletePayoutMethod,
  requestWithdrawal,
  type NewPayoutMethod,
} from '../api/profileApi';

// ── Plan types (matching web) ──────────────────────────────────
export interface PricingOption {
  amountUSD: number;
  bids: number;
  billingCycle: string;
}
export interface Plan {
  planKey: string;
  planType: string;
  label: string;
  description: string;
  isFree: boolean;
  features: string[];
  accentColor: string;
  popular?: boolean;
  bonusBids?: number;
  monthlyBids?: number;
  pricing?: {monthly: PricingOption; yearly: PricingOption};
}
export interface Subscription {
  isPlanActive: boolean;
  planKey: string;
  planLabel: string;
  billingCycle: string | null;
  bidsRemaining: number;
  bidsTotal: number;
  planExpiry: string | null;
}
export interface Invoice {
  type: string;
  label: string;
  amountUSD?: number;
  bids?: number;
  bidsAdded?: number;
  orderId?: string;
  paymentId?: string;
  purchasedAt: string;
  planExpiry?: string;
}

// ── Transaction types (matching web) ──────────────────────────
export interface WalletTransaction {
  _id?: string;
  id?: string;
  type: 'credit' | 'debit';
  category?: string;
  description: string;
  amount: number;
  date?: string;
  createdAt?: string;
  status: 'completed' | 'pending' | 'failed' | 'pending_completion';
  businessPageId?: string | null;
}

// ── Hooks ──────────────────────────────────────────────────────

export function useFreelancerPlans() {
  return useQuery({
    queryKey: ['freelancerPlans'],
    queryFn: async () => {
      const {plansData, invData} = await getFreelancerPlansAndInvoices();
      // Only keep basic and plus — filter + deduplicate (same as web)
      const filtered = (plansData.plans ?? []).filter(
        (p: Plan) => p.planKey === 'basic' || p.planKey === 'plus',
      );
      const uniquePlans = Array.from(
        new Map(filtered.map((p: Plan) => [p.planKey, p])).values(),
      ) as Plan[];
      return {
        plans: uniquePlans,
        subscription: (plansData.subscription ?? {
          isPlanActive: true,
          planKey: 'basic',
          planLabel: 'Basic',
          billingCycle: null,
          bidsRemaining: 0,
          bidsTotal: 0,
          planExpiry: null,
        }) as Subscription,
        invoices: (invData.invoices ?? []) as Invoice[],
      };
    },
    staleTime: 30000,
  });
}

export function useWalletBalance() {
  return useQuery({
    queryKey: ['walletBalance'],
    queryFn: async () => {
      const data = await getWalletStatus();
      return (data.wallet?.balance ?? 0) as number;
    },
    staleTime: 15000,
  });
}

export function useWalletStats() {
  return useQuery({
    queryKey: ['walletStats'],
    queryFn: async () => {
      const data = await getWalletStats();
      return data.stats ?? null;
    },
    staleTime: 30000,
  });
}

export function useWalletTransactions(
  type: 'all' | 'credit' | 'debit' = 'all',
  viewMode = 'freelancer',
) {
  return useQuery({
    queryKey: ['walletTransactions', type, viewMode],
    queryFn: async () => {
      const data = await getWalletTransactions(type, 50, viewMode);
      const txs = (data.transactions ?? []) as WalletTransaction[];
      // Filter out pending (same as web — "Filter out pending transactions as requested")
      const filtered = txs.filter(
        tx => tx.status !== 'pending' && tx.status !== 'pending_completion',
      );
      return {
        transactions: filtered,
        summary: data.summary ?? {totalIn: 0, totalOut: 0, net: 0},
      };
    },
    staleTime: 15000,
  });
}

export function useCreateWalletOrder() {
  return useMutation({
    mutationFn: (amount: number) => createWalletOrder(amount),
  });
}

export function useVerifyWalletPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: verifyWalletPayment,
    onSuccess: () => {
      qc.invalidateQueries({queryKey: ['walletBalance']});
      qc.invalidateQueries({queryKey: ['walletTransactions']});
      qc.invalidateQueries({queryKey: ['walletStats']});
    },
  });
}

export function useEarningsDashboard() {
  return useQuery({
    queryKey: ['earningsDashboard'],
    queryFn: async () => {
      const data = await getEarningsDashboard();
      return data;
    },
    staleTime: 60000,
  });
}

// ── Withdrawals (website: services/api/withdrawals.ts) ─────────────
export function useWithdrawalOverview(enabled = true) {
  return useQuery({
    queryKey: ['withdrawalOverview'],
    queryFn: getWithdrawalOverview,
    enabled,
    staleTime: 15000,
  });
}

export function useAddPayoutMethod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: NewPayoutMethod) => addPayoutMethod(body),
    onSuccess: () => qc.invalidateQueries({queryKey: ['withdrawalOverview']}),
  });
}

export function useSetPrimaryPayoutMethod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => setPrimaryPayoutMethod(id),
    onSuccess: () => qc.invalidateQueries({queryKey: ['withdrawalOverview']}),
  });
}

export function useDeletePayoutMethod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deletePayoutMethod(id),
    onSuccess: () => qc.invalidateQueries({queryKey: ['withdrawalOverview']}),
  });
}

export function useRequestWithdrawal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {amount: number; payoutMethodId: string}) => requestWithdrawal(body),
    retry: 0,
    // Settled, not success: on a lost response the money may still have moved.
    onSettled: () => {
      qc.invalidateQueries({queryKey: ['withdrawalOverview']});
      qc.invalidateQueries({queryKey: ['walletBalance']});
      qc.invalidateQueries({queryKey: ['walletTransactions']});
      qc.invalidateQueries({queryKey: ['walletStats']});
    },
  });
}

import { supabase } from '@/lib/supabase';
import type {
  CharityDonationRow,
  FinancialAuditLogRow,
  NonFoodPaymentRow,
  PayableNonFoodRequestItem,
  PayoutRequestRow,
  SalesWalletRow,
  VerifiedCharityCause,
  WalletTransactionRow,
  WalletTxStatus,
  WalletTxType,
} from '@/types/database';

function requireSupabase() {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }
  return supabase;
}

export type PaymentProviderMode = {
  provider: 'sandbox' | 'razorpay' | 'stripe';
  isSandbox: boolean;
  label: string;
};

export function getPaymentProviderMode(): PaymentProviderMode {
  const configured = (import.meta.env.VITE_PAYMENT_PROVIDER ?? 'sandbox').toLowerCase();
  if (configured === 'razorpay' || configured === 'stripe') {
    return {
      provider: configured,
      isSandbox: false,
      label: configured === 'razorpay' ? 'Razorpay Gateway' : 'Stripe Checkout',
    };
  }
  return {
    provider: 'sandbox',
    isSandbox: true,
    label: 'Sandbox Demo Mode (No real money transferred)',
  };
}

export function createIdempotencyKey(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${randomPart}`;
}

export type WalletDashboardPayload = {
  wallet: SalesWalletRow;
  recentTransactions: WalletTransactionRow[];
  completedTransactionsCount: number;
  withdrawals: PayoutRequestRow[];
};

export async function fetchWalletSummary(userId: string): Promise<WalletDashboardPayload> {
  const client = requireSupabase();

  const [walletRes, txRes, payoutRes] = await Promise.all([
    client.from('sales_wallets').select('*').eq('user_id', userId).maybeSingle(),
    client
      .from('wallet_transactions')
      .select('*')
      .eq('wallet_user_id', userId)
      .order('created_at', { ascending: false })
      .limit(10),
    client
      .from('payout_requests')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(10),
  ]);

  if (walletRes.error) throw new Error(walletRes.error.message);
  if (txRes.error) throw new Error(txRes.error.message);
  if (payoutRes.error) throw new Error(payoutRes.error.message);

  const wallet: SalesWalletRow = walletRes.data ?? {
    user_id: userId,
    available_balance: 0,
    pending_escrow: 0,
    total_earned: 0,
    total_withdrawn: 0,
    updated_at: new Date().toISOString(),
  };

  const recentTransactions = txRes.data ?? [];
  const completedTransactionsCount = recentTransactions.filter(
    (t) => t.status === 'credited' || t.status === 'completed' || t.status === 'withdrawn',
  ).length;

  return {
    wallet,
    recentTransactions,
    completedTransactionsCount,
    withdrawals: payoutRes.data ?? [],
  };
}

export type TransactionPageParams = {
  userId: string;
  search?: string;
  status?: 'all' | WalletTxStatus;
  type?: 'all' | WalletTxType;
  page?: number;
  pageSize?: number;
};

export type TransactionPageResult = {
  items: WalletTransactionRow[];
  totalCount: number;
  page: number;
  pageSize: number;
};

export async function fetchWalletTransactionsPage({
  userId,
  search = '',
  status = 'all',
  type = 'all',
  page = 1,
  pageSize = 10,
}: TransactionPageParams): Promise<TransactionPageResult> {
  const client = requireSupabase();
  const safePage = Math.max(1, page);
  const from = (safePage - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = client
    .from('wallet_transactions')
    .select('*', { count: 'exact' })
    .eq('wallet_user_id', userId);

  if (status !== 'all') {
    query = query.eq('status', status);
  }
  if (type !== 'all') {
    query = query.eq('type', type);
  }
  const cleanSearch = search.trim();
  if (cleanSearch.length > 0) {
    query = query.or(
      `reference_code.ilike.%${cleanSearch}%,notes.ilike.%${cleanSearch}%`,
    );
  }

  const { data, count, error } = await query
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) throw new Error(error.message);

  return {
    items: data ?? [],
    totalCount: count ?? (data?.length ?? 0),
    page: safePage,
    pageSize,
  };
}

export async function fetchPayableNonFoodRequests(): Promise<PayableNonFoodRequestItem[]> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_payable_non_food_requests');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function initiateNonFoodPayment(params: {
  requestId: string;
  idempotencyKey: string;
  simulateOutcome?: 'succeeded' | 'failed' | 'pending';
}): Promise<NonFoodPaymentRow> {
  const client = requireSupabase();
  const mode = getPaymentProviderMode();

  // Check Edge Function intent readiness when a non-sandbox gateway is configured
  if (!mode.isSandbox) {
    const { data: intentData, error: intentErr } = await client.functions.invoke(
      'create-payment-intent',
      {
        body: {
          kind: 'non_food',
          request_id: params.requestId,
          idempotency_key: params.idempotencyKey,
        },
      },
    );
    if (intentErr) throw new Error(intentErr.message);
    if (intentData && intentData.configured === false) {
      throw new Error(
        intentData.message ||
          'Payment provider credentials are not configured on Edge Functions.',
      );
    }
  }

  const { data, error } = await client.rpc('initiate_non_food_payment', {
    p_request_id: params.requestId,
    p_idempotency_key: params.idempotencyKey,
    p_provider: mode.provider,
    p_simulate_outcome: params.simulateOutcome ?? 'succeeded',
  });

  if (error) throw new Error(error.message);
  if (!data) throw new Error('Unable to initiate non-food payment.');
  return data;
}

export async function fetchVerifiedCharityCauses(): Promise<VerifiedCharityCause[]> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_verified_charity_causes');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function fetchMyCharityContributions(
  userId: string,
): Promise<CharityDonationRow[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('charity_donations')
    .select('*')
    .eq('donor_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function submitCharityContribution(params: {
  organizationId: string;
  amount: number;
  message?: string;
  idempotencyKey: string;
  simulateOutcome?: 'succeeded' | 'failed' | 'pending';
}): Promise<CharityDonationRow> {
  const client = requireSupabase();
  const mode = getPaymentProviderMode();

  const { data, error } = await client.rpc('create_charity_contribution', {
    p_organization_id: params.organizationId,
    p_amount: params.amount,
    p_message: params.message ?? '',
    p_idempotency_key: params.idempotencyKey,
    p_provider: mode.provider,
    p_simulate_outcome: params.simulateOutcome ?? 'succeeded',
  });

  if (error) throw new Error(error.message);
  if (!data) throw new Error('Charity contribution failed.');
  return data;
}

export async function fetchMyWithdrawals(userId: string): Promise<PayoutRequestRow[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('payout_requests')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function submitWithdrawalRequest(params: {
  amount: number;
  methodType: 'upi' | 'bank_transfer';
  upiId?: string;
  accountHolder?: string;
  accountNumber?: string;
  ifscCode?: string;
  bankName?: string;
  idempotencyKey: string;
}): Promise<PayoutRequestRow> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('request_wallet_withdrawal', {
    p_amount: params.amount,
    p_method_type: params.methodType,
    p_upi_id: params.upiId ?? null,
    p_account_holder: params.accountHolder ?? null,
    p_account_number: params.accountNumber ?? null,
    p_ifsc_code: params.ifscCode ?? null,
    p_bank_name: params.bankName ?? null,
    p_idempotency_key: params.idempotencyKey,
  });

  if (error) throw new Error(error.message);
  if (!data) throw new Error('Withdrawal request could not be processed.');
  return data;
}

export type AdminFinancialOverview = {
  nonFoodPayments: NonFoodPaymentRow[];
  payoutRequests: PayoutRequestRow[];
  charityDonations: CharityDonationRow[];
  auditLogs: FinancialAuditLogRow[];
};

export async function fetchAdminFinancialOverview(): Promise<AdminFinancialOverview> {
  const client = requireSupabase();
  const [paymentsRes, payoutsRes, charityRes, auditRes] = await Promise.all([
    client
      .from('non_food_payments')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50),
    client
      .from('payout_requests')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50),
    client
      .from('charity_donations')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50),
    client
      .from('financial_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  if (paymentsRes.error) throw new Error(paymentsRes.error.message);
  if (payoutsRes.error) throw new Error(payoutsRes.error.message);
  if (charityRes.error) throw new Error(charityRes.error.message);
  if (auditRes.error) throw new Error(auditRes.error.message);

  return {
    nonFoodPayments: paymentsRes.data ?? [],
    payoutRequests: payoutsRes.data ?? [],
    charityDonations: charityRes.data ?? [],
    auditLogs: auditRes.data ?? [],
  };
}

export async function adminProcessWithdrawal(params: {
  payoutId: string;
  decision: 'processing' | 'completed' | 'rejected' | 'failed';
  referenceNumber?: string;
  reason?: string;
}): Promise<PayoutRequestRow> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_process_withdrawal', {
    p_payout_id: params.payoutId,
    p_decision: params.decision,
    p_reference_number: params.referenceNumber ?? null,
    p_reason: params.reason ?? null,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Failed to process withdrawal.');
  return data;
}

export async function adminRefundNonFoodPayment(params: {
  paymentId: string;
  reason: string;
}): Promise<NonFoodPaymentRow> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_refund_non_food_payment', {
    p_payment_id: params.paymentId,
    p_reason: params.reason,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Failed to refund payment.');
  return data;
}

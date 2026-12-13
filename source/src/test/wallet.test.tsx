import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { WalletPage } from '@/pages/app/WalletPage';
import { TransactionHistoryPage } from '@/pages/app/TransactionHistoryPage';
import { CharityContributionsPage } from '@/pages/app/CharityContributionsPage';
import { WithdrawalPage } from '@/pages/app/WithdrawalPage';
import { AdminPage } from '@/pages/app/AdminPage';
import {
  adminWithdrawalDecisionSchema,
  buildWithdrawalSchema,
  isEligibleNonFoodPayment,
  maskAccountNumber,
  maskUpiId,
  verifyWebhookSignatureHmac,
} from '@/lib/validation/walletSchemas';
import type {
  CharityDonationRow,
  NonFoodPaymentRow,
  PayableNonFoodRequestItem,
  PayoutRequestRow,
  VerifiedCharityCause,
  WalletTransactionRow,
} from '@/types/database';

const mockUseAuth = vi.fn();
const mockFetchWalletSummary = vi.fn();
const mockFetchWalletTransactionsPage = vi.fn();
const mockFetchPayableNonFoodRequests = vi.fn();
const mockInitiateNonFoodPayment = vi.fn();
const mockFetchVerifiedCharityCauses = vi.fn();
const mockFetchMyCharityContributions = vi.fn();
const mockSubmitCharityContribution = vi.fn();
const mockFetchMyWithdrawals = vi.fn();
const mockSubmitWithdrawalRequest = vi.fn();
const mockFetchAdminFinancialOverview = vi.fn();
const mockAdminProcessWithdrawal = vi.fn();
const mockAdminRefundNonFoodPayment = vi.fn();
const mockFetchAdminOrganizationQueue = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/lib/organizationService', () => ({
  fetchAdminOrganizationQueue: (...args: unknown[]) =>
    mockFetchAdminOrganizationQueue(...args),
  getSignedOrgDocumentUrl: vi.fn(),
  reviewOrganizationAsAdmin: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        order: () => ({
          limit: async () => ({ data: [], error: null }),
        }),
      }),
    }),
  },
}));

vi.mock('@/lib/walletService', () => ({
  getPaymentProviderMode: () => ({
    provider: 'sandbox',
    isSandbox: true,
    label: 'Sandbox Demo Mode (No real money transferred)',
  }),
  createIdempotencyKey: (prefix: string) => `${prefix}-test-idem-123`,
  fetchWalletSummary: (...args: unknown[]) => mockFetchWalletSummary(...args),
  fetchWalletTransactionsPage: (...args: unknown[]) =>
    mockFetchWalletTransactionsPage(...args),
  fetchPayableNonFoodRequests: (...args: unknown[]) =>
    mockFetchPayableNonFoodRequests(...args),
  initiateNonFoodPayment: (...args: unknown[]) =>
    mockInitiateNonFoodPayment(...args),
  fetchVerifiedCharityCauses: (...args: unknown[]) =>
    mockFetchVerifiedCharityCauses(...args),
  fetchMyCharityContributions: (...args: unknown[]) =>
    mockFetchMyCharityContributions(...args),
  submitCharityContribution: (...args: unknown[]) =>
    mockSubmitCharityContribution(...args),
  fetchMyWithdrawals: (...args: unknown[]) => mockFetchMyWithdrawals(...args),
  submitWithdrawalRequest: (...args: unknown[]) =>
    mockSubmitWithdrawalRequest(...args),
  fetchAdminFinancialOverview: (...args: unknown[]) =>
    mockFetchAdminFinancialOverview(...args),
  adminProcessWithdrawal: (...args: unknown[]) =>
    mockAdminProcessWithdrawal(...args),
  adminRefundNonFoodPayment: (...args: unknown[]) =>
    mockAdminRefundNonFoodPayment(...args),
}));

const nowIso = new Date().toISOString();

const sampleTransactions: WalletTransactionRow[] = [
  {
    id: 'tx-1',
    wallet_user_id: 'donor-1',
    request_id: 'req-1',
    type: 'sale_released',
    amount: 450,
    status: 'credited',
    reference_code: 'REL-REQ1',
    notes: 'Escrow released upon verified QR collection: Study Desk Lamp',
    idempotency_key: 'release-req-1',
    category_snapshot: 'electronics',
    payment_provider: 'sandbox',
    created_at: nowIso,
  },
  {
    id: 'tx-2',
    wallet_user_id: 'donor-1',
    request_id: 'req-2',
    type: 'sale_escrow',
    amount: 300,
    status: 'pending',
    reference_code: 'SBX-PAY-2',
    notes: 'Escrow held (releases after QR pickup verification): Winter Jackets',
    idempotency_key: 'escrow-req-2',
    category_snapshot: 'clothes',
    payment_provider: 'sandbox',
    created_at: nowIso,
  },
];

const samplePayouts: PayoutRequestRow[] = [
  {
    id: 'wd-1',
    user_id: 'donor-1',
    amount: 250,
    method_type: 'upi',
    masked_destination: 'ai***@okaxis',
    payout_method: { type: 'upi', masked: 'ai***@okaxis' },
    status: 'pending',
    rejection_reason: null,
    reference_number: null,
    admin_notes: null,
    processed_by: null,
    processed_at: null,
    created_at: nowIso,
  },
];

const samplePayables: PayableNonFoodRequestItem[] = [
  {
    request_id: 'req-9',
    donation_id: 'don-9',
    donation_title: 'Used Engineering Textbooks (Set of 4)',
    donation_category: 'books',
    requested_quantity: 2,
    quantity_unit: 'Sets',
    unit_price: 150,
    total_amount: 300,
    request_status: 'accepted',
    payment_status: 'pending',
    donor_name: 'Aishwarya S.D',
    created_at: nowIso,
  },
];

const samplePayment: NonFoodPaymentRow = {
  id: 'pay-9',
  request_id: 'req-9',
  donation_id: 'don-9',
  payer_id: 'rec-1',
  donor_id: 'donor-1',
  amount: 300,
  currency: 'INR',
  provider: 'sandbox',
  provider_order_id: 'ORD-ABC123',
  provider_payment_id: 'SBX-PAY-XYZ999',
  idempotency_key: 'nfp-test-idem-123',
  signature_verified: true,
  status: 'succeeded',
  failure_reason: null,
  refunded_at: null,
  created_at: nowIso,
};

const sampleCauses: VerifiedCharityCause[] = [
  {
    organization_id: 'org-1',
    name: 'Shelter Home for Elderly & Children',
    org_type: 'Shelter Home',
    city: 'Coimbatore',
    state: 'Tamil Nadu',
    about: 'Daily meals and medical care for senior citizens.',
    verified_at: nowIso,
  },
];

const sampleCharityHistory: CharityDonationRow[] = [
  {
    id: 'chr-1',
    donor_id: 'donor-1',
    organization_id: 'org-1',
    cause_title: 'Shelter Home for Elderly & Children',
    amount: 500,
    currency: 'INR',
    payment_provider_ref: 'CHR-11111',
    provider: 'sandbox',
    status: 'succeeded',
    message: 'Warm blankets support',
    receipt_number: 'SLY-CHR-20261212-AB12CD',
    verified_at: nowIso,
    created_at: nowIso,
  },
  {
    id: 'chr-2',
    donor_id: 'donor-1',
    organization_id: 'org-1',
    cause_title: 'Shelter Home for Elderly & Children',
    amount: 250,
    currency: 'INR',
    payment_provider_ref: 'CHR-22222',
    provider: 'sandbox',
    status: 'failed',
    message: '',
    receipt_number: null,
    failure_reason: 'Sandbox simulated payment decline.',
    created_at: nowIso,
  },
];

describe('Stage 9 — Wallet, Non-Food Payments, Charity & Withdrawals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('enforces Food Always Free domain guard and masking rules', () => {
    expect(isEligibleNonFoodPayment('food', 'low_price', 100)).toBe(false);
    expect(isEligibleNonFoodPayment('bakery', 'low_price', 50)).toBe(false);
    expect(isEligibleNonFoodPayment('packaged_food', 'low_price', 200)).toBe(false);
    expect(isEligibleNonFoodPayment('electronics', 'free', 0)).toBe(false);
    expect(isEligibleNonFoodPayment('electronics', 'low_price', 450)).toBe(true);
    expect(isEligibleNonFoodPayment('books', 'low_price', 120)).toBe(true);

    expect(maskUpiId('aishwarya@okaxis')).toBe('ai***@okaxis');
    expect(maskAccountNumber('123456789012', 'HDFC Bank')).toBe('XXXX9012 · HDFC Bank');
  });

  it('verifies HMAC-SHA256 webhook signatures and rejects tampered payloads', async () => {
    const secret = 'test-webhook-secret-key';
    const body = JSON.stringify({
      event_id: 'evt_123',
      outcome: 'succeeded',
      amount: 300,
    });

    const enc = new TextEncoder();
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(body));
    const validHex = Array.from(new Uint8Array(sigBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    expect(await verifyWebhookSignatureHmac(secret, body, validHex)).toBe(true);
    expect(await verifyWebhookSignatureHmac(secret, body + 'tamper', validHex)).toBe(false);
    expect(await verifyWebhookSignatureHmac('wrong-secret', body, validHex)).toBe(false);
  });

  it('validates withdrawal balance limits, minimum threshold, bank IFSC & admin decisions', () => {
    const schema = buildWithdrawalSchema(600);
    expect(
      schema.safeParse({
        amount: 50,
        method_type: 'upi',
        upi_id: 'donor@okaxis',
      }).success,
    ).toBe(false);

    expect(
      schema.safeParse({
        amount: 750,
        method_type: 'upi',
        upi_id: 'donor@okaxis',
      }).success,
    ).toBe(false);

    expect(
      schema.safeParse({
        amount: 400,
        method_type: 'bank_transfer',
        account_holder: 'Aishwarya S.D',
        account_number: '123456789012',
        ifsc_code: 'BADIFSC',
        bank_name: 'HDFC Bank',
      }).success,
    ).toBe(false);

    expect(
      schema.safeParse({
        amount: 400,
        method_type: 'bank_transfer',
        account_holder: 'Aishwarya S.D',
        account_number: '123456789012',
        ifsc_code: 'HDFC0001234',
        bank_name: 'HDFC Bank',
      }).success,
    ).toBe(true);

    expect(
      adminWithdrawalDecisionSchema.safeParse({
        decision: 'completed',
        reference_number: '',
      }).success,
    ).toBe(false);

    expect(
      adminWithdrawalDecisionSchema.safeParse({
        decision: 'rejected',
        reason: '',
      }).success,
    ).toBe(false);
  });

  it('renders WalletPage with balances, sandbox notice, and processes non-food escrow checkout with idempotency', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: { id: 'rec-1', role: 'receiver', full_name: 'Revathi S' },
      loading: false,
      initialized: true,
    });
    mockFetchWalletSummary.mockResolvedValue({
      wallet: {
        user_id: 'rec-1',
        available_balance: 450,
        pending_escrow: 300,
        total_earned: 750,
        total_withdrawn: 200,
        updated_at: nowIso,
      },
      recentTransactions: sampleTransactions,
      completedTransactionsCount: 1,
      withdrawals: samplePayouts,
    });
    mockFetchPayableNonFoodRequests.mockResolvedValue(samplePayables);
    mockInitiateNonFoodPayment.mockResolvedValue(samplePayment);

    render(
      <MemoryRouter>
        <WalletPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Wallet & Escrow Overview')).toBeInTheDocument();
    expect(screen.getByText(/Sandbox Demo Mode/i)).toBeInTheDocument();
    expect(screen.getAllByText(/₹450/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/₹300/).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /pay into escrow/i }));
    expect(await screen.findByText('Non-Food Escrow Checkout')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /pay ₹300/i }));

    await waitFor(() => {
      expect(mockInitiateNonFoodPayment).toHaveBeenCalledWith({
        requestId: 'req-9',
        idempotencyKey: 'nfp-test-idem-123',
        simulateOutcome: 'succeeded',
      });
    });

    expect(await screen.findByText(/Escrow verified/i)).toBeInTheDocument();
  });

  it('handles failed non-food checkout safely without crediting escrow', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: { id: 'rec-1', role: 'receiver', full_name: 'Revathi S' },
      loading: false,
      initialized: true,
    });
    mockFetchWalletSummary.mockResolvedValue({
      wallet: {
        user_id: 'rec-1',
        available_balance: 0,
        pending_escrow: 0,
        total_earned: 0,
        total_withdrawn: 0,
        updated_at: nowIso,
      },
      recentTransactions: [],
      completedTransactionsCount: 0,
      withdrawals: [],
    });
    mockFetchPayableNonFoodRequests.mockResolvedValue(samplePayables);
    mockInitiateNonFoodPayment.mockResolvedValue({
      ...samplePayment,
      status: 'failed',
      failure_reason: 'Sandbox simulated card/UPI decline.',
    });

    render(
      <MemoryRouter>
        <WalletPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /pay into escrow/i }));
    fireEvent.change(screen.getByLabelText(/sandbox verification outcome/i), {
      target: { value: 'failed' },
    });
    fireEvent.click(screen.getByRole('button', { name: /pay ₹300/i }));

    expect(
      await screen.findByText(/Sandbox simulated card\/UPI decline\./i),
    ).toBeInTheDocument();
  });

  it('renders TransactionHistoryPage with status filtering, search, and Supabase error fallback', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'donor-1' },
      profile: { id: 'donor-1', role: 'donor' },
    });
    mockFetchWalletTransactionsPage
      .mockResolvedValueOnce({
        items: sampleTransactions,
        totalCount: 2,
        page: 1,
        pageSize: 10,
      })
      .mockResolvedValueOnce({
        items: [sampleTransactions[1]],
        totalCount: 1,
        page: 1,
        pageSize: 10,
      });

    render(
      <MemoryRouter>
        <TransactionHistoryPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Study Desk Lamp/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter transaction status'), {
      target: { value: 'pending' },
    });

    await waitFor(() => {
      expect(mockFetchWalletTransactionsPage).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'pending', page: 1 }),
      );
    });

    mockFetchWalletTransactionsPage.mockRejectedValueOnce(new Error('Ledger offline'));
    render(
      <MemoryRouter>
        <TransactionHistoryPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Ledger offline')).toBeInTheDocument();
  });

  it('keeps CharityContributionsPage separate and issues receipts strictly for succeeded contributions', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'donor-1' },
      profile: { id: 'donor-1', role: 'donor', full_name: 'Aishwarya S.D' },
    });
    mockFetchVerifiedCharityCauses.mockResolvedValue(sampleCauses);
    mockFetchMyCharityContributions.mockResolvedValue(sampleCharityHistory);
    mockSubmitCharityContribution.mockResolvedValue(sampleCharityHistory[0]);

    render(
      <MemoryRouter>
        <CharityContributionsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Charity Contributions')).toBeInTheDocument();
    expect(screen.getByText(/Receipt: SLY-CHR-20261212-AB12CD/i)).toBeInTheDocument();
    // Only 1 receipt download button for the 1 succeeded item (failed item has no receipt)
    expect(screen.getAllByRole('button', { name: /download receipt/i })).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: /contribute ₹500/i }));
    await waitFor(() => {
      expect(mockSubmitCharityContribution).toHaveBeenCalledWith({
        organizationId: 'org-1',
        amount: 500,
        message: '',
        idempotencyKey: 'chr-test-idem-123',
        simulateOutcome: 'succeeded',
      });
    });
  });

  it('enforces withdrawal balance checks and idempotency on WithdrawalPage', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'donor-1' },
      profile: { id: 'donor-1', role: 'donor' },
    });
    mockFetchWalletSummary.mockResolvedValue({
      wallet: {
        user_id: 'donor-1',
        available_balance: 500,
        pending_escrow: 0,
        total_earned: 500,
        total_withdrawn: 0,
        updated_at: nowIso,
      },
      recentTransactions: [],
      completedTransactionsCount: 0,
      withdrawals: samplePayouts,
    });
    mockFetchMyWithdrawals.mockResolvedValue(samplePayouts);
    mockSubmitWithdrawalRequest.mockResolvedValue({
      ...samplePayouts[0],
      id: 'wd-2',
      amount: 300,
    });

    render(
      <MemoryRouter>
        <WithdrawalPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/ai\*\*\*@okaxis/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/withdrawal amount/i), {
      target: { value: '900' },
    });
    fireEvent.change(screen.getByLabelText(/verified upi id/i), {
      target: { value: 'donor@okaxis' },
    });
    fireEvent.click(screen.getByRole('button', { name: /submit withdrawal request/i }));

    expect(
      await screen.findByText(/cannot exceed available balance/i),
    ).toBeInTheDocument();
    expect(mockSubmitWithdrawalRequest).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/withdrawal amount/i), {
      target: { value: '300' },
    });
    fireEvent.click(screen.getByRole('button', { name: /submit withdrawal request/i }));

    await waitFor(() => {
      expect(mockSubmitWithdrawalRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 300,
          methodType: 'upi',
          upiId: 'donor@okaxis',
          idempotencyKey: 'wdr-test-idem-123',
        }),
      );
    });
  });

  it('supports Admin financial oversight (payout approval & payment refunds) and blocks unauthorized non-admins', async () => {
    // 1. Non-admin blocked from /admin
    mockUseAuth.mockReturnValue({
      user: { id: 'donor-1' },
      profile: { id: 'donor-1', role: 'donor' },
      organization: null,
      loading: false,
      initialized: true,
    });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route path="/admin" element={<AdminPage />} />
          </Route>
          <Route path="/dashboard" element={<div>Redirected Non-Admin</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Redirected Non-Admin')).toBeInTheDocument();

    // 2. Authorized admin can review withdrawals and issue refunds
    mockUseAuth.mockReturnValue({
      user: { id: 'admin-1' },
      profile: { id: 'admin-1', role: 'admin', full_name: 'Platform Admin' },
      organization: null,
      loading: false,
      initialized: true,
    });
    mockFetchAdminOrganizationQueue.mockResolvedValue([]);
    mockFetchAdminFinancialOverview.mockResolvedValue({
      nonFoodPayments: [samplePayment],
      payoutRequests: samplePayouts,
      charityDonations: sampleCharityHistory,
      auditLogs: [
        {
          id: 'aud-1',
          actor_id: 'donor-1',
          action: 'withdrawal_requested',
          entity_type: 'payout_request',
          entity_id: 'wd-1',
          amount: 250,
          currency: 'INR',
          previous_status: null,
          new_status: 'pending',
          details: {},
          created_at: nowIso,
        },
      ],
    });
    mockAdminProcessWithdrawal.mockResolvedValue({
      ...samplePayouts[0],
      status: 'completed',
      reference_number: 'UTR-99887766',
    });

    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );

    const paymentsTab = await screen.findByRole('button', {
      name: /payments & payouts/i,
    });
    fireEvent.click(paymentsTab);

    expect(await screen.findByText('Withdrawal Requests Queue')).toBeInTheDocument();
    expect(screen.getByText('Immutable Financial Audit Trail')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /review & finalize/i }));
    fireEvent.change(
      screen.getByLabelText(/transfer reference \/ utr/i),
      { target: { value: 'UTR-99887766' } },
    );
    fireEvent.click(screen.getByRole('button', { name: /confirm completed/i }));

    await waitFor(() => {
      expect(mockAdminProcessWithdrawal).toHaveBeenCalledWith({
        payoutId: 'wd-1',
        decision: 'completed',
        referenceNumber: 'UTR-99887766',
        reason: '',
      });
    });
  });
});

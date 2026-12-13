import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  HeartHandshake,
  History,
  Loader2,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import {
  NonFoodCheckoutModal,
  renderPaymentStatusBadge,
} from '@/components/wallet/NonFoodCheckoutModal';
import { useAuth } from '@/contexts/AuthContext';
import { formatDateShort, formatINR } from '@/lib/dashboardService';
import {
  fetchPayableNonFoodRequests,
  fetchWalletSummary,
  getPaymentProviderMode,
  type WalletDashboardPayload,
} from '@/lib/walletService';
import type { NonFoodPaymentRow, PayableNonFoodRequestItem } from '@/types/database';

const TX_TYPE_LABELS: Record<string, string> = {
  sale_escrow: 'Escrow Hold',
  sale_released: 'Escrow Released',
  withdrawal_requested: 'Withdrawal Reserved',
  withdrawal_paid: 'Withdrawal Settled',
  refund: 'Refund / Reversal',
};

export const WalletPage: React.FC = () => {
  const { user, profile } = useAuth();
  const mode = getPaymentProviderMode();

  const [data, setData] = useState<WalletDashboardPayload | null>(null);
  const [payableItems, setPayableItems] = useState<PayableNonFoodRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkoutItem, setCheckoutItem] = useState<PayableNonFoodRequestItem | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const loadWallet = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [summary, payables] = await Promise.all([
        fetchWalletSummary(user.id),
        fetchPayableNonFoodRequests().catch(() => []),
      ]);
      setData(summary);
      setPayableItems(payables);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load sales wallet.');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet]);

  const handleCheckoutDone = (payment: NonFoodPaymentRow) => {
    if (payment.status === 'succeeded') {
      setBanner({
        type: 'success',
        text: `Escrow verified (${formatINR(payment.amount)}). Donor wallet receives funds strictly after QR pickup completion.`,
      });
    } else if (payment.status === 'failed') {
      setBanner({
        type: 'error',
        text: payment.failure_reason || 'Payment failed. Escrow was not credited.',
      });
    } else {
      setBanner({
        type: 'success',
        text: 'Payment is awaiting webhook confirmation in pending state.',
      });
    }
    void loadWallet();
  };

  if (loading) {
    return (
      <Card padding="lg">
        <div className="flex items-center gap-3 text-sm font-semibold text-brand-navy">
          <Loader2 className="h-5 w-5 animate-spin text-brand-blue" />
          Loading Non-Food Sales Wallet...
        </div>
      </Card>
    );
  }

  if (error || !data) {
    return (
      <Card padding="lg" className="border-red-200">
        <div className="flex items-start gap-2.5 text-xs text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error ?? 'Wallet could not be loaded.'}</span>
        </div>
      </Card>
    );
  }

  const { wallet, recentTransactions, completedTransactionsCount, withdrawals } = data;

  return (
    <div className="space-y-6">
      <Card variant="mint" padding="lg">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="mint">Non-Food Sales Wallet</Badge>
              <Badge variant={mode.isSandbox ? 'amber' : 'blue'}>{mode.label}</Badge>
            </div>
            <h1 className="mt-2.5 text-2xl font-extrabold text-brand-navy">
              Wallet &amp; Escrow Overview
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Food, Bakery &amp; Packaged Food listings are always 100% free and never generate wallet earnings. Charitable contributions live separately on the Charity ledger.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/wallet/withdraw"
              className="inline-flex h-10 items-center gap-2 rounded-full bg-brand-cerulean px-4 text-xs font-semibold text-white shadow-cta hover:bg-brand-blue"
            >
              <ArrowDownToLine className="h-4 w-4" />
              Withdraw Funds
            </Link>
            <Link
              to="/charity"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-border-subtle bg-white px-4 text-xs font-semibold text-brand-navy hover:bg-surface-canvas"
            >
              <HeartHandshake className="h-4 w-4 text-brand-teal" />
              Charity Ledger
            </Link>
          </div>
        </div>
      </Card>

      {banner && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border p-4 text-xs font-semibold ${
            banner.type === 'success'
              ? 'border-[#cdece5] bg-brand-mint-soft text-[#007B68]'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Wallet KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card padding="md">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Available Balance</p>
              <p className="mt-2 text-2xl font-extrabold text-brand-navy">
                {formatINR(wallet.available_balance)}
              </p>
              <p className="mt-1 text-xs text-muted">Eligible for withdrawal</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-mint-soft text-brand-teal">
              <Wallet className="h-5 w-5" />
            </span>
          </div>
        </Card>

        <Card padding="md">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Pending Escrow</p>
              <p className="mt-2 text-2xl font-extrabold text-brand-navy">
                {formatINR(wallet.pending_escrow)}
              </p>
              <p className="mt-1 text-xs text-muted">Releases on QR verification</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
              <Clock className="h-5 w-5" />
            </span>
          </div>
        </Card>

        <Card padding="md">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Total Eligible Sales</p>
              <p className="mt-2 text-2xl font-extrabold text-brand-navy">
                {formatINR(wallet.total_earned)}
              </p>
              <p className="mt-1 text-xs text-muted">Non-food verified handovers</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-blue-soft text-brand-blue">
              <ShieldCheck className="h-5 w-5" />
            </span>
          </div>
        </Card>

        <Card padding="md">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Completed Transactions</p>
              <p className="mt-2 text-2xl font-extrabold text-brand-navy">
                {completedTransactionsCount}
              </p>
              <p className="mt-1 text-xs text-muted">
                Withdrawn: {formatINR(wallet.total_withdrawn)}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-surface-subtle text-brand-navy">
              <History className="h-5 w-5" />
            </span>
          </div>
        </Card>
      </div>

      {/* Receiver Pending Non-Food Checkouts */}
      {(profile?.role === 'receiver' || payableItems.length > 0) && payableItems.length > 0 && (
        <Card padding="lg" className="border-brand-blue/25 bg-brand-blue-soft/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-brand-navy">
                Non-Food Escrow Checkout Queue
              </h2>
              <p className="text-xs text-muted">
                Complete low-price non-food payments into escrow before pickup QR verification.
              </p>
            </div>
            <Badge variant="blue">{payableItems.length} Requests</Badge>
          </div>
          <div className="mt-4 space-y-3">
            {payableItems.map((item) => {
              const needsPayment =
                item.payment_status === 'pending' ||
                item.payment_status === 'failed' ||
                item.payment_status === 'not_required';
              return (
                <div
                  key={item.request_id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-border-subtle bg-white p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-brand-navy">
                        {item.donation_title}
                      </span>
                      {renderPaymentStatusBadge(item.payment_status)}
                    </div>
                    <p className="text-xs text-muted">
                      {item.requested_quantity} {item.quantity_unit} × {formatINR(item.unit_price)}{' '}
                      = <strong className="text-brand-navy">{formatINR(item.total_amount)}</strong> · Donor: {item.donor_name}
                    </p>
                  </div>
                  {needsPayment && (
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<CreditCard className="h-3.5 w-3.5" />}
                      onClick={() => setCheckoutItem(item)}
                    >
                      Pay into Escrow
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Recent Wallet Activity + Withdrawal Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card padding="lg" className="lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-brand-navy">Recent Wallet Activity</h2>
              <p className="text-xs text-muted">Latest escrow holds, releases, and reversals</p>
            </div>
            <Link
              to="/wallet/transactions"
              className="inline-flex items-center gap-1 text-xs font-bold text-brand-blue hover:underline"
            >
              Full History
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-border-subtle p-6 text-center text-xs text-muted">
              No non-food sales wallet transactions yet.
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {recentTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex flex-col justify-between gap-2 rounded-2xl border border-border-subtle p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold text-brand-navy">
                        {TX_TYPE_LABELS[tx.type] ?? tx.type}
                      </span>
                      {renderPaymentStatusBadge(tx.status)}
                    </div>
                    <p className="mt-1 truncate text-xs text-muted">
                      {tx.notes || tx.reference_code || 'Non-food ledger entry'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {formatDateShort(tx.created_at)}
                      {tx.reference_code ? ` · Ref: ${tx.reference_code}` : ''}
                    </p>
                  </div>
                  <span className="text-sm font-extrabold text-brand-navy">
                    {tx.type === 'withdrawal_requested' || tx.type === 'withdrawal_paid' || tx.type === 'refund'
                      ? `-${formatINR(tx.amount)}`
                      : `+${formatINR(tx.amount)}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card padding="lg" className="lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-brand-navy">Recent Withdrawals</h2>
              <p className="text-xs text-muted">Masked payout status &amp; Admin review tracking</p>
            </div>
            <Link
              to="/wallet/withdraw"
              className="inline-flex items-center gap-1 text-xs font-bold text-brand-blue hover:underline"
            >
              Manage
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {withdrawals.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-border-subtle p-6 text-center text-xs text-muted">
              No withdrawal requests submitted yet.
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {withdrawals.slice(0, 5).map((wd) => (
                <div
                  key={wd.id}
                  className="rounded-2xl border border-border-subtle p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-brand-navy">
                      {formatINR(wd.amount)}
                    </span>
                    {renderPaymentStatusBadge(wd.status)}
                  </div>
                  <p className="mt-1 text-muted">{wd.masked_destination}</p>
                  {wd.reference_number && (
                    <p className="mt-1 font-mono text-[11px] text-[#007B68]">
                      Ref: {wd.reference_number}
                    </p>
                  )}
                  {wd.rejection_reason && (
                    <p className="mt-1 text-[11px] text-red-700">Reason: {wd.rejection_reason}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <NonFoodCheckoutModal
        isOpen={checkoutItem !== null}
        onClose={() => setCheckoutItem(null)}
        item={checkoutItem}
        onCompleted={handleCheckoutDone}
      />
    </div>
  );
};

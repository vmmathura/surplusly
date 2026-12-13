import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowLeft,
  CheckCircle2,
  Landmark,
  Loader2,
  Lock,
  Smartphone,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { renderPaymentStatusBadge } from '@/components/wallet/NonFoodCheckoutModal';
import { useAuth } from '@/contexts/AuthContext';
import { formatDateShort, formatINR } from '@/lib/dashboardService';
import {
  buildWithdrawalSchema,
  MIN_WITHDRAWAL_INR,
} from '@/lib/validation/walletSchemas';
import {
  createIdempotencyKey,
  fetchMyWithdrawals,
  fetchWalletSummary,
  submitWithdrawalRequest,
} from '@/lib/walletService';
import type { PayoutRequestRow } from '@/types/database';

export const WithdrawalPage: React.FC = () => {
  const { user } = useAuth();
  const [availableBalance, setAvailableBalance] = useState(0);
  const [withdrawals, setWithdrawals] = useState<PayoutRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [amount, setAmount] = useState('');
  const [methodType, setMethodType] = useState<'upi' | 'bank_transfer'>('upi');
  const [upiId, setUpiId] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [bankName, setBankName] = useState('');

  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    createIdempotencyKey('wdr'),
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const loadData = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [summary, history] = await Promise.all([
        fetchWalletSummary(user.id),
        fetchMyWithdrawals(user.id),
      ]);
      setAvailableBalance(summary.wallet.available_balance);
      setWithdrawals(history);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load withdrawal balance.');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setFieldErrors({});

    const schema = buildWithdrawalSchema(availableBalance);
    const parsed = schema.safeParse({
      amount,
      method_type: methodType,
      upi_id: upiId,
      account_holder: accountHolder,
      account_number: accountNumber,
      ifsc_code: ifscCode,
      bank_name: bankName,
    });

    if (!parsed.success) {
      const nextErrs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'amount');
        if (!nextErrs[key]) nextErrs[key] = issue.message;
      }
      setFieldErrors(nextErrs);
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitWithdrawalRequest({
        amount: parsed.data.amount,
        methodType: parsed.data.method_type,
        upiId: parsed.data.upi_id,
        accountHolder: parsed.data.account_holder,
        accountNumber: parsed.data.account_number,
        ifscCode: parsed.data.ifsc_code,
        bankName: parsed.data.bank_name,
        idempotencyKey,
      });
      setIdempotencyKey(createIdempotencyKey('wdr'));
      setAmount('');
      setBanner({
        type: 'success',
        text: `Withdrawal request for ${formatINR(created.amount)} submitted (status: Pending Admin Review).`,
      });
      await loadData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not submit withdrawal request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card variant="mint" padding="lg">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <Link
              to="/wallet"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-blue hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Wallet Overview
            </Link>
            <h1 className="mt-2 text-2xl font-extrabold text-brand-navy">
              Withdrawal Requests
            </h1>
            <p className="mt-1 text-xs text-muted">
              Withdraw available non-food sales earnings via UPI or Bank Transfer. Payouts settle only after Admin confirmation.
            </p>
          </div>
          <div className="rounded-2xl border border-[#cdece5] bg-white px-4 py-3 text-right">
            <p className="text-[11px] font-semibold text-muted">Available Balance</p>
            <p className="text-xl font-extrabold text-brand-navy">
              {formatINR(availableBalance)}
            </p>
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

      {loading ? (
        <Card padding="lg">
          <div className="flex items-center gap-2 text-xs text-muted">
            <Loader2 className="h-4 w-4 animate-spin text-brand-blue" />
            Loading withdrawal balance &amp; history...
          </div>
        </Card>
      ) : error ? (
        <Card padding="lg" className="border-red-200">
          <div className="flex items-start gap-2 text-xs text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card padding="lg" className="space-y-4 lg:col-span-6">
            <h2 className="text-base font-extrabold text-brand-navy">
              Request Payout (Min {formatINR(MIN_WITHDRAWAL_INR)})
            </h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label="Withdrawal Amount (INR) *"
                type="number"
                step="1"
                placeholder={`Minimum ${MIN_WITHDRAWAL_INR}`}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                error={fieldErrors.amount}
              />

              <div>
                <span className="mb-1.5 block text-xs font-bold text-brand-navy">
                  Payout Method *
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMethodType('upi')}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors ${
                      methodType === 'upi'
                        ? 'border-brand-blue bg-brand-blue-soft text-brand-blue'
                        : 'border-border-subtle bg-white text-brand-navy'
                    }`}
                  >
                    <Smartphone className="h-4 w-4" />
                    UPI Transfer
                  </button>
                  <button
                    type="button"
                    onClick={() => setMethodType('bank_transfer')}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors ${
                      methodType === 'bank_transfer'
                        ? 'border-brand-blue bg-brand-blue-soft text-brand-blue'
                        : 'border-border-subtle bg-white text-brand-navy'
                    }`}
                  >
                    <Landmark className="h-4 w-4" />
                    Bank Transfer
                  </button>
                </div>
              </div>

              {methodType === 'upi' ? (
                <Input
                  label="Verified UPI ID *"
                  placeholder="e.g. aishwarya@okaxis"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  error={fieldErrors.upi_id}
                />
              ) : (
                <div className="space-y-3">
                  <Input
                    label="Account Holder Name *"
                    value={accountHolder}
                    onChange={(e) => setAccountHolder(e.target.value)}
                    error={fieldErrors.account_holder}
                  />
                  <Input
                    label="Bank Account Number *"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    error={fieldErrors.account_number}
                  />
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Input
                      label="IFSC Code *"
                      placeholder="e.g. HDFC0001234"
                      value={ifscCode}
                      onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                      error={fieldErrors.ifsc_code}
                    />
                    <Input
                      label="Bank Name *"
                      placeholder="e.g. HDFC Bank"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      error={fieldErrors.bank_name}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 rounded-xl bg-surface-subtle p-3 text-[11px] text-muted">
                <Lock className="h-3.5 w-3.5 shrink-0 text-brand-teal" />
                <span>
                  Balances are reserved server-side on submission and full account digits are masked in payout history.
                </span>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                disabled={submitting}
                leftIcon={
                  submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowDownToLine className="h-4 w-4" />
                  )
                }
              >
                {submitting ? 'Reserving & Submitting...' : 'Submit Withdrawal Request'}
              </Button>
            </form>
          </Card>

          <Card padding="lg" className="space-y-4 lg:col-span-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-brand-navy">
                Withdrawal Status History
              </h2>
              <Badge variant="navy">{withdrawals.length} Requests</Badge>
            </div>

            {withdrawals.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border-subtle p-6 text-center text-xs text-muted">
                No withdrawal requests yet.
              </div>
            ) : (
              <div className="space-y-3">
                {withdrawals.map((w) => (
                  <div
                    key={w.id}
                    className="rounded-2xl border border-border-subtle p-4 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-brand-navy">
                        {formatINR(w.amount)}
                      </span>
                      {renderPaymentStatusBadge(w.status)}
                    </div>
                    <p className="mt-1 text-muted">
                      Destination: <strong className="text-brand-navy">{w.masked_destination}</strong>
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      Requested: {formatDateShort(w.created_at)}
                    </p>
                    {w.reference_number && (
                      <p className="mt-1.5 font-mono text-[11px] text-[#007B68]">
                        Settlement Ref: {w.reference_number}
                      </p>
                    )}
                    {w.rejection_reason && (
                      <p className="mt-1.5 rounded-lg bg-red-50 p-2 text-[11px] text-red-700">
                        Reason: {w.rejection_reason}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};

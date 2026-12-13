import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  HeartHandshake,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { renderPaymentStatusBadge } from '@/components/wallet/NonFoodCheckoutModal';
import { formatDateShort, formatINR } from '@/lib/dashboardService';
import {
  adminProcessWithdrawal,
  adminRefundNonFoodPayment,
  fetchAdminFinancialOverview,
  type AdminFinancialOverview,
} from '@/lib/walletService';
import { adminWithdrawalDecisionSchema } from '@/lib/validation/walletSchemas';

export const AdminPaymentsPanel: React.FC = () => {
  const [overview, setOverview] = useState<AdminFinancialOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  const [activePayoutId, setActivePayoutId] = useState<string | null>(null);
  const [payoutRefInput, setPayoutRefInput] = useState('');
  const [payoutReasonInput, setPayoutReasonInput] = useState('');

  const [refundingPaymentId, setRefundingPaymentId] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminFinancialOverview();
      setOverview(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin financial overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handlePayoutAction = async (
    payoutId: string,
    decision: 'processing' | 'completed' | 'rejected' | 'failed',
  ) => {
    setBanner(null);
    const parsed = adminWithdrawalDecisionSchema.safeParse({
      decision,
      reference_number: payoutRefInput,
      reason: payoutReasonInput,
    });
    if (!parsed.success) {
      setBanner({
        type: 'error',
        text: parsed.error.issues[0]?.message ?? 'Invalid withdrawal decision.',
      });
      return;
    }

    setBusyId(payoutId);
    try {
      const updated = await adminProcessWithdrawal({
        payoutId,
        decision,
        referenceNumber: parsed.data.reference_number,
        reason: parsed.data.reason,
      });
      setActivePayoutId(null);
      setPayoutRefInput('');
      setPayoutReasonInput('');
      setBanner({
        type: 'success',
        text: `Withdrawal updated to ${updated.status}. Immutable financial audit entry recorded.`,
      });
      await loadOverview();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to process withdrawal.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRefundPayment = async (paymentId: string) => {
    setBanner(null);
    if (refundReason.trim().length < 4) {
      setBanner({
        type: 'error',
        text: 'Enter a clear refund reason (at least 4 characters).',
      });
      return;
    }

    setBusyId(paymentId);
    try {
      const refunded = await adminRefundNonFoodPayment({
        paymentId,
        reason: refundReason.trim(),
      });
      setRefundingPaymentId(null);
      setRefundReason('');
      setBanner({
        type: 'success',
        text: `Non-food payment ${refunded.id.slice(0, 8)} refunded (${formatINR(refunded.amount)}).`,
      });
      await loadOverview();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to process refund.',
      });
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <Card padding="lg">
        <div className="flex items-center gap-2 text-xs text-muted">
          <Loader2 className="h-4 w-4 animate-spin text-brand-blue" />
          Loading financial records, payouts &amp; immutable audit logs...
        </div>
      </Card>
    );
  }

  if (error || !overview) {
    return (
      <Card padding="lg" className="border-red-200">
        <div className="flex items-start gap-2 text-xs text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error ?? 'Failed to load financial console.'}</span>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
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

      {/* Withdrawal Requests Queue */}
      <Card padding="lg" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-brand-blue" />
            <h2 className="text-base font-extrabold text-brand-navy">
              Withdrawal Requests Queue
            </h2>
          </div>
          <Badge variant="navy">{overview.payoutRequests.length} Requests</Badge>
        </div>

        {overview.payoutRequests.length === 0 ? (
          <p className="text-xs text-muted">No withdrawal requests submitted yet.</p>
        ) : (
          <div className="space-y-3">
            {overview.payoutRequests.map((wd) => {
              const isActionable = wd.status === 'pending' || wd.status === 'processing';
              const isSelected = activePayoutId === wd.id;
              return (
                <div
                  key={wd.id}
                  className="rounded-2xl border border-border-subtle p-4 text-xs"
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-brand-navy">
                          {formatINR(wd.amount)}
                        </span>
                        {renderPaymentStatusBadge(wd.status)}
                        <Badge variant="neutral">{wd.method_type}</Badge>
                      </div>
                      <p className="mt-1 text-muted">
                        Destination: <strong className="text-brand-navy">{wd.masked_destination}</strong> ·{' '}
                        {formatDateShort(wd.created_at)}
                      </p>
                      {wd.reference_number && (
                        <p className="mt-1 font-mono text-[11px] text-[#007B68]">
                          Ref: {wd.reference_number}
                        </p>
                      )}
                      {wd.rejection_reason && (
                        <p className="mt-1 text-red-700">Reason: {wd.rejection_reason}</p>
                      )}
                    </div>

                    {isActionable && (
                      <div className="flex flex-wrap gap-2">
                        {wd.status === 'pending' && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busyId === wd.id}
                            onClick={() => void handlePayoutAction(wd.id, 'processing')}
                          >
                            Mark Processing
                          </Button>
                        )}
                        <Button
                          variant="teal"
                          size="sm"
                          onClick={() =>
                            setActivePayoutId(isSelected ? null : wd.id)
                          }
                        >
                          Review &amp; Finalize
                        </Button>
                      </div>
                    )}
                  </div>

                  {isSelected && isActionable && (
                    <div className="mt-3 space-y-3 border-t border-border-subtle pt-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <Input
                          label="Transfer Reference / UTR (Required to Complete)"
                          placeholder="e.g. UTR-987654321"
                          value={payoutRefInput}
                          onChange={(e) => setPayoutRefInput(e.target.value)}
                        />
                        <Input
                          label="Rejection / Failure Reason (Required to Reject/Fail)"
                          placeholder="e.g. Invalid IFSC code mismatch"
                          value={payoutReasonInput}
                          onChange={(e) => setPayoutReasonInput(e.target.value)}
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="teal"
                          size="sm"
                          disabled={busyId === wd.id}
                          onClick={() => void handlePayoutAction(wd.id, 'completed')}
                        >
                          Confirm Completed
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="border-red-200 text-red-700 hover:bg-red-50"
                          disabled={busyId === wd.id}
                          onClick={() => void handlePayoutAction(wd.id, 'rejected')}
                        >
                          Reject &amp; Refund Wallet
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busyId === wd.id}
                          onClick={() => void handlePayoutAction(wd.id, 'failed')}
                        >
                          Mark Failed
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Non-Food Payments & Refund Console */}
      <Card padding="lg" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-brand-teal" />
            <h2 className="text-base font-extrabold text-brand-navy">
              Non-Food Escrow Payments, Refunds &amp; Failures
            </h2>
          </div>
          <Badge variant="blue">{overview.nonFoodPayments.length} Payments</Badge>
        </div>

        {overview.nonFoodPayments.length === 0 ? (
          <p className="text-xs text-muted">No non-food checkout payments recorded yet.</p>
        ) : (
          <div className="space-y-3">
            {overview.nonFoodPayments.map((pay) => (
              <div
                key={pay.id}
                className="rounded-2xl border border-border-subtle p-4 text-xs"
              >
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-brand-navy">
                        {formatINR(pay.amount)}
                      </span>
                      {renderPaymentStatusBadge(pay.status)}
                      <Badge variant="neutral">{pay.provider}</Badge>
                    </div>
                    <p className="mt-1 text-muted">
                      Order: {pay.provider_order_id || '—'} ·{' '}
                      {pay.provider_payment_id ? `Pay Ref: ${pay.provider_payment_id} · ` : ''}
                      {formatDateShort(pay.created_at)}
                    </p>
                    {pay.failure_reason && (
                      <p className="mt-1 text-red-700">Note: {pay.failure_reason}</p>
                    )}
                  </div>

                  {pay.status === 'succeeded' && (
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                      onClick={() =>
                        setRefundingPaymentId(
                          refundingPaymentId === pay.id ? null : pay.id,
                        )
                      }
                    >
                      Refund
                    </Button>
                  )}
                </div>

                {refundingPaymentId === pay.id && (
                  <div className="mt-3 flex flex-col gap-2 border-t border-border-subtle pt-3 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <Input
                        label="Refund Reason *"
                        placeholder="e.g. Damaged non-food item cancelled before collection"
                        value={refundReason}
                        onChange={(e) => setRefundReason(e.target.value)}
                      />
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-red-200 text-red-700 hover:bg-red-50"
                      disabled={busyId === pay.id}
                      onClick={() => void handleRefundPayment(pay.id)}
                    >
                      Confirm Refund
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Separate Charity Contributions & Audit Logs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card padding="lg" className="space-y-3 lg:col-span-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <HeartHandshake className="h-4 w-4 text-brand-teal" />
              <h3 className="text-sm font-extrabold text-brand-navy">
                Charity Contributions Ledger (Separate)
              </h3>
            </div>
            <Badge variant="mint">{overview.charityDonations.length}</Badge>
          </div>
          {overview.charityDonations.length === 0 ? (
            <p className="text-xs text-muted">No charitable donations recorded.</p>
          ) : (
            <div className="space-y-2">
              {overview.charityDonations.map((ch) => (
                <div
                  key={ch.id}
                  className="flex items-center justify-between rounded-xl border border-border-subtle p-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-brand-navy">
                      {ch.cause_title || ch.organization_id}
                    </p>
                    <p className="text-[11px] text-muted">
                      {formatDateShort(ch.created_at)}
                      {ch.receipt_number ? ` · ${ch.receipt_number}` : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-extrabold text-brand-navy">{formatINR(ch.amount)}</p>
                    {renderPaymentStatusBadge(ch.status)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card padding="lg" className="space-y-3 lg:col-span-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-brand-blue" />
              <h3 className="text-sm font-extrabold text-brand-navy">
                Immutable Financial Audit Trail
              </h3>
            </div>
            <Badge variant="navy">{overview.auditLogs.length}</Badge>
          </div>
          {overview.auditLogs.length === 0 ? (
            <p className="text-xs text-muted">No audit entries logged yet.</p>
          ) : (
            <div className="space-y-2">
              {overview.auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-border-subtle p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-brand-navy">{log.action}</span>
                    <span className="text-[11px] text-muted">
                      {formatDateShort(log.created_at)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {log.entity_type}
                    {log.amount !== null ? ` · ${formatINR(log.amount)}` : ''}
                    {log.new_status ? ` · Status: ${log.new_status}` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};

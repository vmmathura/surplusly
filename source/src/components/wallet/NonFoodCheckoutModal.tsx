import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { formatINR } from '@/lib/dashboardService';
import {
  createIdempotencyKey,
  getPaymentProviderMode,
  initiateNonFoodPayment,
} from '@/lib/walletService';
import { CATEGORY_META } from '@/lib/validation/donationSchemas';
import type { NonFoodPaymentRow, PayableNonFoodRequestItem } from '@/types/database';

interface NonFoodCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: PayableNonFoodRequestItem | null;
  onCompleted: (payment: NonFoodPaymentRow) => void;
}

export const NonFoodCheckoutModal: React.FC<NonFoodCheckoutModalProps> = ({
  isOpen,
  onClose,
  item,
  onCompleted,
}) => {
  const mode = getPaymentProviderMode();
  const [sandboxOutcome, setSandboxOutcome] = useState<'succeeded' | 'failed' | 'pending'>(
    'succeeded',
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    createIdempotencyKey('nfp'),
  );

  if (!item) return null;

  const handlePay = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const payment = await initiateNonFoodPayment({
        requestId: item.request_id,
        idempotencyKey,
        simulateOutcome: sandboxOutcome,
      });
      setIdempotencyKey(createIdempotencyKey('nfp'));
      onCompleted(payment);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Non-Food Escrow Checkout"
      subtitle="Funds are held securely in escrow and released to the donor only after QR pickup verification."
    >
      <div className="space-y-4">
        <div
          className={`rounded-2xl border p-3.5 text-xs ${
            mode.isSandbox
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-[#cdece5] bg-brand-mint-soft text-[#007B68]'
          }`}
        >
          <p className="font-extrabold">
            {mode.isSandbox
              ? 'Sandbox Demo Mode (No real money transferred)'
              : mode.label}
          </p>
          <p className="mt-1">
            {mode.isSandbox
              ? 'Live gateway secrets are not configured. Payments are verified atomically on Supabase with idempotency protection for testing.'
              : 'Server-side gateway order & webhook signature verification enabled.'}
          </p>
        </div>

        <div className="rounded-2xl border border-border-subtle bg-surface-subtle p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-extrabold text-brand-navy">{item.donation_title}</span>
            <Badge variant="blue">{CATEGORY_META[item.donation_category].label}</Badge>
          </div>
          <div className="mt-3 space-y-1.5 text-muted">
            <div className="flex justify-between">
              <span>Quantity Requested</span>
              <strong className="text-brand-navy">
                {item.requested_quantity} {item.quantity_unit}
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Low-Price Unit Cost</span>
              <strong className="text-brand-navy">{formatINR(item.unit_price)}</strong>
            </div>
            <div className="flex justify-between border-t border-border-subtle pt-2 text-sm">
              <span className="font-bold text-brand-navy">Escrow Total</span>
              <strong className="font-extrabold text-brand-blue">
                {formatINR(item.total_amount)}
              </strong>
            </div>
          </div>
        </div>

        {mode.isSandbox && (
          <div className="space-y-1.5">
            <label
              htmlFor="sandbox-outcome-select"
              className="block text-xs font-bold text-brand-navy"
            >
              Sandbox Verification Outcome
            </label>
            <select
              id="sandbox-outcome-select"
              value={sandboxOutcome}
              onChange={(e) =>
                setSandboxOutcome(e.target.value as 'succeeded' | 'failed' | 'pending')
              }
              className="h-10 w-full rounded-xl border border-border-subtle bg-white px-3 text-xs font-semibold text-brand-navy"
            >
              <option value="succeeded">Verify &amp; Hold in Escrow (Success)</option>
              <option value="pending">Hold as Pending Gateway Confirmation</option>
              <option value="failed">Simulate Payment Decline (Failed)</option>
            </select>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center gap-2 text-[11px] text-muted">
          <Lock className="h-3.5 w-3.5 text-brand-teal" />
          <span>No raw card data is stored on Surplusly. Food items remain 100% free.</span>
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="outline" size="md" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="md"
            disabled={submitting}
            onClick={() => void handlePay()}
            leftIcon={
              submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : sandboxOutcome === 'succeeded' ? (
                <ShieldCheck className="h-4 w-4" />
              ) : (
                <CreditCard className="h-4 w-4" />
              )
            }
          >
            {submitting ? 'Verifying Server-Side...' : `Pay ${formatINR(item.total_amount)}`}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export function renderPaymentStatusBadge(status: string) {
  switch (status) {
    case 'escrow_held':
    case 'released':
    case 'succeeded':
    case 'credited':
    case 'completed':
    case 'withdrawn':
    case 'paid':
      return (
        <Badge variant="mint" icon={<CheckCircle2 className="h-3 w-3" />}>
          {status.replace(/_/g, ' ')}
        </Badge>
      );
    case 'failed':
    case 'rejected':
    case 'refunded':
    case 'cancelled':
      return <Badge variant="red">{status.replace(/_/g, ' ')}</Badge>;
    default:
      return <Badge variant="amber">{status.replace(/_/g, ' ')}</Badge>;
  }
}

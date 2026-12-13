import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Download,
  HeartHandshake,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { renderPaymentStatusBadge } from '@/components/wallet/NonFoodCheckoutModal';
import { useAuth } from '@/contexts/AuthContext';
import { formatDateShort, formatINR } from '@/lib/dashboardService';
import {
  createIdempotencyKey,
  fetchMyCharityContributions,
  fetchVerifiedCharityCauses,
  getPaymentProviderMode,
  submitCharityContribution,
} from '@/lib/walletService';
import { charityContributionSchema } from '@/lib/validation/walletSchemas';
import type { CharityDonationRow, VerifiedCharityCause } from '@/types/database';

const PRESET_AMOUNTS = [250, 500, 1000, 2500];

export const CharityContributionsPage: React.FC = () => {
  const { user, profile } = useAuth();
  const mode = getPaymentProviderMode();

  const [causes, setCauses] = useState<VerifiedCharityCause[]>([]);
  const [history, setHistory] = useState<CharityDonationRow[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [amount, setAmount] = useState('500');
  const [message, setMessage] = useState('');
  const [sandboxOutcome, setSandboxOutcome] = useState<'succeeded' | 'failed' | 'pending'>(
    'succeeded',
  );
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    createIdempotencyKey('chr'),
  );
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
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
      const [verifiedCauses, myContributions] = await Promise.all([
        fetchVerifiedCharityCauses(),
        fetchMyCharityContributions(user.id),
      ]);
      setCauses(verifiedCauses);
      setHistory(myContributions);
      setSelectedOrgId((prev) => prev || verifiedCauses[0]?.organization_id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load charity directory.');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedCause = causes.find((c) => c.organization_id === selectedOrgId) ?? null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setFieldError(null);

    const parsed = charityContributionSchema.safeParse({
      organization_id: selectedOrgId,
      amount,
      message,
    });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? 'Invalid contribution details.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitCharityContribution({
        organizationId: parsed.data.organization_id,
        amount: parsed.data.amount,
        message: parsed.data.message,
        idempotencyKey,
        simulateOutcome: sandboxOutcome,
      });
      setIdempotencyKey(createIdempotencyKey('chr'));
      if (created.status === 'succeeded') {
        setMessage('');
        setBanner({
          type: 'success',
          text: `Contribution verified (${formatINR(created.amount)}). Receipt ${created.receipt_number ?? ''} issued.`,
        });
      } else if (created.status === 'failed') {
        setBanner({
          type: 'error',
          text: created.failure_reason || 'Contribution payment declined. No receipt issued.',
        });
      } else {
        setBanner({
          type: 'success',
          text: 'Contribution saved as pending verification. Receipt issues after confirmation.',
        });
      }
      await loadData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to process contribution.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadReceipt = (item: CharityDonationRow) => {
    if (item.status !== 'succeeded' || !item.receipt_number) return;
    const text = [
      'SURPLUSLY — VERIFIED CHARITABLE CONTRIBUTION RECEIPT',
      `Receipt Number: ${item.receipt_number}`,
      `Contributor: ${profile?.full_name || profile?.email || item.donor_id}`,
      `Beneficiary Organization: ${item.cause_title || item.organization_id}`,
      `Amount: ${formatINR(item.amount)} (${item.currency})`,
      `Payment Status: ${item.status.toUpperCase()}`,
      `Provider Mode: ${item.provider || 'sandbox'}`,
      `Date: ${new Date(item.verified_at || item.created_at).toLocaleString('en-IN')}`,
      item.message ? `Message: ${item.message}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${item.receipt_number}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <Card variant="mint" padding="lg">
        <div className="flex flex-wrap items-center gap-2">
          <HeartHandshake className="h-5 w-5 text-brand-teal" />
          <Badge variant="mint">Separate Charity Ledger</Badge>
          <Badge variant={mode.isSandbox ? 'amber' : 'blue'}>{mode.label}</Badge>
        </div>
        <h1 className="mt-2 text-2xl font-extrabold text-brand-navy">
          Charity Contributions
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Support Admin-verified organizations directly. Charitable contributions are stored in a dedicated ledger (`charity_donations`) strictly separate from Non-Food Sales Wallets.
        </p>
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
            Loading verified organizations from Supabase...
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
              Contribute to a Verified Organization
            </h2>

            {causes.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border-subtle p-6 text-center text-xs text-muted">
                No Admin-verified beneficiary organizations are active in the directory yet.
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="charity-org-select"
                    className="mb-1.5 block text-xs font-bold text-brand-navy"
                  >
                    Verified Cause / Organization *
                  </label>
                  <select
                    id="charity-org-select"
                    value={selectedOrgId}
                    onChange={(e) => setSelectedOrgId(e.target.value)}
                    className="h-11 w-full rounded-xl border border-border-subtle bg-white px-3 text-sm text-brand-navy"
                  >
                    {causes.map((c) => (
                      <option key={c.organization_id} value={c.organization_id}>
                        {c.name} ({c.org_type} · {c.city})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedCause && (
                  <div className="rounded-2xl border border-[#cdece5] bg-surplusly-mint-card p-3.5 text-xs">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-brand-teal" />
                      <span className="font-extrabold text-brand-navy">
                        {selectedCause.name}
                      </span>
                      <Badge variant="mint" icon={<ShieldCheck className="h-3 w-3" />}>
                        Verified Org
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-muted">
                      {selectedCause.about || `${selectedCause.org_type} serving ${selectedCause.city}, ${selectedCause.state}.`}
                    </p>
                  </div>
                )}

                <div>
                  <span className="mb-1.5 block text-xs font-bold text-brand-navy">
                    Select Amount (INR) *
                  </span>
                  <div className="mb-2 flex flex-wrap gap-2">
                    {PRESET_AMOUNTS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAmount(String(preset))}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                          Number(amount) === preset
                            ? 'bg-brand-cerulean text-white'
                            : 'border border-border-subtle bg-white text-brand-navy hover:bg-surface-canvas'
                        }`}
                      >
                        {formatINR(preset)}
                      </button>
                    ))}
                  </div>
                  <Input
                    aria-label="Custom contribution amount"
                    type="number"
                    min={10}
                    step="1"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </div>

                <Input
                  label="Optional Message"
                  placeholder="Write a note for the verified organization..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />

                {mode.isSandbox && (
                  <div>
                    <label
                      htmlFor="charity-sandbox-outcome"
                      className="mb-1 block text-xs font-bold text-brand-navy"
                    >
                      Sandbox Payment Simulation
                    </label>
                    <select
                      id="charity-sandbox-outcome"
                      value={sandboxOutcome}
                      onChange={(e) =>
                        setSandboxOutcome(
                          e.target.value as 'succeeded' | 'failed' | 'pending',
                        )
                      }
                      className="h-10 w-full rounded-xl border border-border-subtle bg-white px-3 text-xs text-brand-navy"
                    >
                      <option value="succeeded">Verify Successful Payment (Issue Receipt)</option>
                      <option value="pending">Hold Pending Verification</option>
                      <option value="failed">Simulate Failed Payment</option>
                    </select>
                  </div>
                )}

                {fieldError && (
                  <p className="text-xs font-semibold text-red-600">{fieldError}</p>
                )}

                <Button
                  type="submit"
                  variant="teal"
                  size="lg"
                  fullWidth
                  disabled={submitting}
                >
                  {submitting
                    ? 'Processing...'
                    : `Contribute ${formatINR(Number(amount) || 0)}`}
                </Button>
              </form>
            )}
          </Card>

          <Card padding="lg" className="space-y-4 lg:col-span-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-brand-navy">
                Contribution History &amp; Receipts
              </h2>
              <Badge variant="navy">{history.length} Records</Badge>
            </div>

            {history.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border-subtle p-6 text-center text-xs text-muted">
                No charitable contributions recorded yet. Receipts generate exclusively after verified successful payments.
              </div>
            ) : (
              <div className="space-y-3">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-border-subtle p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-brand-navy">
                        {item.cause_title || 'Verified Organization'}
                      </span>
                      {renderPaymentStatusBadge(item.status)}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-muted">
                      <span>{formatDateShort(item.created_at)}</span>
                      <strong className="text-sm text-brand-navy">
                        {formatINR(item.amount)}
                      </strong>
                    </div>
                    {item.receipt_number && item.status === 'succeeded' && (
                      <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-2.5">
                        <span className="font-mono text-[11px] text-[#007B68]">
                          Receipt: {item.receipt_number}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          leftIcon={<Download className="h-3.5 w-3.5" />}
                          onClick={() => handleDownloadReceipt(item)}
                        >
                          Download Receipt
                        </Button>
                      </div>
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

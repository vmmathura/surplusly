import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  History,
  Loader2,
  QrCode,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { DonorPickupQrModal } from '@/components/pickup/DonorPickupQrModal';
import { markPickupReadyAndIssueQr } from '@/lib/collectionService';
import { formatDateShort } from '@/lib/dashboardService';
import {
  fetchDonorIncomingRequests,
  respondToDonationRequest,
} from '@/lib/requestService';
import { CATEGORY_META } from '@/lib/validation/donationSchemas';
import { rejectRequestSchema } from '@/lib/validation/requestSchemas';
import type {
  DonorIncomingRequestItem,
  PickupQrPass,
  RequestStatus,
} from '@/types/database';

const STATUS_FILTERS: Array<{ id: 'all' | RequestStatus; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'accepted', label: 'Accepted' },
  { id: 'ready_for_pickup', label: 'Ready for Pickup' },
  { id: 'collected', label: 'Collected' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'cancelled', label: 'Cancelled' },
];

export const IncomingRequestsPage: React.FC = () => {
  const [requests, setRequests] = useState<DonorIncomingRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | RequestStatus>('all');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectionError, setRejectionError] = useState<string | undefined>();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [activeQrPass, setActiveQrPass] = useState<{
    pass: PickupQrPass;
    donationTitle: string;
    organizationName: string;
  } | null>(null);

  const loadIncoming = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchDonorIncomingRequests();
      setRequests(list);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load incoming requests.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadIncoming();
  }, [loadIncoming]);

  const filtered = useMemo(
    () =>
      requests.filter((r) => (statusFilter === 'all' ? true : r.status === statusFilter)),
    [requests, statusFilter]
  );

  const handleAccept = async (req: DonorIncomingRequestItem) => {
    setBanner(null);
    setBusyId(req.id);
    try {
      await respondToDonationRequest({
        requestId: req.id,
        decision: 'accepted',
      });
      setBanner({
        type: 'success',
        text: `Accepted ${req.organization_name}'s request for ${req.requested_quantity} ${req.quantity_unit}. Remaining quantity updated atomically.`,
      });
      await loadIncoming();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not accept request.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async (req: DonorIncomingRequestItem) => {
    setBanner(null);
    const parsed = rejectRequestSchema.safeParse({ reason: rejectionReason });
    if (!parsed.success) {
      setRejectionError(parsed.error.issues[0]?.message);
      return;
    }

    setRejectionError(undefined);
    setBusyId(req.id);
    try {
      await respondToDonationRequest({
        requestId: req.id,
        decision: 'rejected',
        rejectionReason: parsed.data.reason,
      });
      setRejectingId(null);
      setRejectionReason('');
      setBanner({
        type: 'success',
        text: `Declined ${req.organization_name}'s request.`,
      });
      await loadIncoming();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not reject request.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkReadyAndIssueQr = async (req: DonorIncomingRequestItem) => {
    setBanner(null);
    setBusyId(req.id);
    try {
      const pass = await markPickupReadyAndIssueQr(req.id);
      setActiveQrPass({
        pass,
        donationTitle: req.donation_title,
        organizationName: req.organization_name,
      });
      setBanner({
        type: 'success',
        text: `Pickup marked Ready for ${req.organization_name} and single-use QR pass issued.`,
      });
      await loadIncoming();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not issue pickup QR pass.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card variant="mint" padding="lg">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-extrabold text-brand-navy">Incoming Donation Requests</h1>
            <p className="mt-1 text-sm text-muted">
              Review verified organization requests, mark pickups ready, and issue single-use QR
              passes for collection.
            </p>
          </div>
          <Link
            to="/collections"
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-border-subtle bg-white px-4 text-xs font-semibold text-brand-navy hover:bg-surface-canvas"
          >
            <History className="h-4 w-4 text-brand-blue" />
            Collection History
          </Link>
        </div>
      </Card>

      {banner && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border p-4 text-xs font-medium ${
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

      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((tab) => {
          const count =
            tab.id === 'all'
              ? requests.length
              : requests.filter((r) => r.status === tab.id).length;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === tab.id
                  ? 'bg-brand-cerulean text-white'
                  : 'border border-border-subtle bg-white text-brand-navy hover:bg-surface-canvas'
              }`}
            >
              {tab.label} ({count})
            </button>
          );
        })}
      </div>

      {loading ? (
        <Card padding="lg">
          <div className="flex items-center gap-3 text-sm font-semibold text-brand-navy">
            <Loader2 className="h-5 w-5 animate-spin text-brand-blue" />
            Loading incoming requests...
          </div>
        </Card>
      ) : filtered.length === 0 ? (
        <Card padding="lg" className="text-center">
          <p className="text-sm font-bold text-brand-navy">No requests in this view</p>
          <p className="mt-1 text-xs text-muted">
            When verified organizations request your published donations, they appear here.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((req) => {
            const isPending = req.status === 'pending';
            const isRejecting = rejectingId === req.id;
            const isBusy = busyId === req.id;

            return (
              <Card key={req.id} padding="lg" className="space-y-4">
                <div className="flex flex-col justify-between gap-4 border-b border-border-subtle pb-4 sm:flex-row sm:items-start">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-extrabold text-brand-navy">
                        {req.donation_title}
                      </h2>
                      <Badge variant="neutral">{CATEGORY_META[req.donation_category].label}</Badge>
                      <Badge
                        variant={
                          req.status === 'collected'
                            ? 'mint'
                            : req.status === 'accepted' || req.status === 'ready_for_pickup'
                              ? 'blue'
                              : req.status === 'pending'
                                ? 'amber'
                                : 'red'
                        }
                      >
                        {req.status === 'ready_for_pickup' ? 'Ready for Pickup' : req.status}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-brand-navy">
                      <span className="inline-flex items-center gap-1 font-bold">
                        <Building2 className="h-3.5 w-3.5 text-brand-blue" />
                        {req.organization_name} ({req.organization_type})
                      </span>
                      <Badge
                        variant={req.organization_verification_status === 'approved' ? 'mint' : 'amber'}
                        icon={<ShieldCheck className="h-3 w-3" />}
                      >
                        {req.organization_verification_status === 'approved'
                          ? 'Verified Org'
                          : req.organization_verification_status}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                      <span>
                        Requested:{' '}
                        <strong className="text-brand-navy">
                          {req.requested_quantity} {req.quantity_unit}
                        </strong>{' '}
                        ({req.donation_quantity_remaining} {req.quantity_unit} remaining)
                      </span>
                      {req.beneficiary_count != null && (
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-brand-teal" />
                          {req.beneficiary_count} beneficiaries
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-brand-blue" />
                        Pickup: {req.preferred_pickup_time}
                      </span>
                    </div>

                    {req.purpose && (
                      <p className="text-xs text-brand-navy">
                        <strong>Purpose:</strong> {req.purpose}
                      </p>
                    )}
                    {req.note && (
                      <p className="text-xs text-muted">
                        <strong>Message:</strong> {req.note}
                      </p>
                    )}
                  </div>

                  {isPending && (
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button
                        variant="teal"
                        size="sm"
                        disabled={isBusy}
                        leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                        onClick={() => void handleAccept(req)}
                      >
                        Accept Request
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        leftIcon={<XCircle className="h-3.5 w-3.5 text-red-600" />}
                        onClick={() => {
                          setRejectingId(isRejecting ? null : req.id);
                          setRejectionReason('');
                          setRejectionError(undefined);
                        }}
                      >
                        Reject
                      </Button>
                    </div>
                  )}
                </div>

                {/* Action History */}
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-muted">
                  <span>Requested: {formatDateShort(req.created_at)}</span>
                  {req.accepted_at && <span>Accepted: {formatDateShort(req.accepted_at)}</span>}
                  {req.responded_at && !req.accepted_at && (
                    <span>Responded: {formatDateShort(req.responded_at)}</span>
                  )}
                  {req.collected_at && <span>Collected: {formatDateShort(req.collected_at)}</span>}
                </div>

                {req.rejection_reason && (
                  <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    <strong>Rejection Reason:</strong> {req.rejection_reason}
                  </p>
                )}

                {isRejecting && (
                  <div className="space-y-3 rounded-2xl border border-red-200 bg-red-50/70 p-4">
                    <Input
                      label="Rejection Reason *"
                      placeholder="Explain why this request is declined..."
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      error={rejectionError}
                    />
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => setRejectingId(null)}>
                        Cancel
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleConfirmReject(req)}
                      >
                        Confirm Reject
                      </Button>
                    </div>
                  </div>
                )}

                {(req.status === 'accepted' || req.status === 'ready_for_pickup') && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-blue/20 bg-brand-blue-soft/45 p-3.5">
                    <div className="text-xs">
                      <p className="font-bold text-brand-navy">
                        {req.status === 'ready_for_pickup'
                          ? 'Pickup Ready — Present QR to Receiver'
                          : 'Accepted — Coordinate Handover'}
                      </p>
                      <p className="text-[11px] text-muted">
                        {req.status === 'ready_for_pickup'
                          ? 'Display or refresh the single-use QR pass for verification at pickup.'
                          : 'Mark Ready for Pickup to notify the receiver and generate a single-use QR pass.'}
                      </p>
                    </div>
                    <Button
                      variant={req.status === 'ready_for_pickup' ? 'primary' : 'teal'}
                      size="sm"
                      disabled={isBusy}
                      leftIcon={<QrCode className="h-3.5 w-3.5" />}
                      onClick={() => void handleMarkReadyAndIssueQr(req)}
                    >
                      {req.status === 'ready_for_pickup'
                        ? 'Show / Refresh Pickup QR'
                        : 'Mark Ready for Pickup & Issue QR'}
                    </Button>
                  </div>
                )}

                {req.ready_for_pickup_at && (
                  <p className="text-[11px] text-muted">
                    Ready for Pickup: {formatDateShort(req.ready_for_pickup_at)}
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <DonorPickupQrModal
        isOpen={activeQrPass !== null}
        onClose={() => setActiveQrPass(null)}
        pass={activeQrPass?.pass ?? null}
        donationTitle={activeQrPass?.donationTitle ?? ''}
        organizationName={activeQrPass?.organizationName ?? ''}
      />
    </div>
  );
};

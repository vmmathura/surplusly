import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Compass,
  Loader2,
  Lock,
  MapPin,
  Phone,
  QrCode,
  Users,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { formatDateShort } from '@/lib/dashboardService';
import {
  cancelMyDonationRequest,
  fetchReceiverMyRequests,
} from '@/lib/requestService';
import { CATEGORY_META } from '@/lib/validation/donationSchemas';
import type { ReceiverMyRequestItem } from '@/types/database';

export const MyRequestsPage: React.FC = () => {
  const location = useLocation();
  const requestedTitle = (location.state as { requestedTitle?: string } | null)?.requestedTitle;

  const [requests, setRequests] = useState<ReceiverMyRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    requestedTitle
      ? {
          type: 'success',
          text: `Request submitted for "${requestedTitle}". The donor has been notified.`,
        }
      : null
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchReceiverMyRequests();
      setRequests(data);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not load your requests.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const handleCancel = async (req: ReceiverMyRequestItem) => {
    setBanner(null);
    setBusyId(req.id);
    try {
      await cancelMyDonationRequest(req.id);
      setBanner({
        type: 'success',
        text: `Cancelled request for "${req.donation_title}".`,
      });
      await loadRequests();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not cancel request.',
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
            <h1 className="text-2xl font-extrabold text-brand-navy">My Requests</h1>
            <p className="mt-1 text-sm text-muted">
              Track your organization&rsquo;s donation requests. Exact pickup address and contact
              unlock automatically once accepted.
            </p>
          </div>
          <Link
            to="/discover"
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-brand-cerulean px-5 text-xs font-semibold text-white shadow-cta hover:bg-brand-blue"
          >
            <Compass className="h-4 w-4" />
            Browse Nearby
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

      {loading ? (
        <Card padding="lg">
          <div className="flex items-center gap-3 text-sm font-semibold text-brand-navy">
            <Loader2 className="h-5 w-5 animate-spin text-brand-blue" />
            Loading your requests...
          </div>
        </Card>
      ) : requests.length === 0 ? (
        <Card padding="lg" className="text-center">
          <p className="text-sm font-bold text-brand-navy">No requests submitted yet</p>
          <p className="mt-1 text-xs text-muted">
            Browse verified 15 km listings and submit a request when your organization needs
            supplies.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {requests.map((req) => {
            const canCancel =
              req.status === 'pending' ||
              req.status === 'accepted' ||
              req.status === 'ready_for_pickup';
            const canScanQr =
              req.status === 'accepted' || req.status === 'ready_for_pickup';
            const isUnlocked =
              req.status === 'accepted' ||
              req.status === 'ready_for_pickup' ||
              req.status === 'collected';

            return (
              <Card key={req.id} padding="lg" className="space-y-3">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/discover/${req.donation_id}`}
                        className="text-base font-extrabold text-brand-navy hover:text-brand-blue"
                      >
                        {req.donation_title}
                      </Link>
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

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                      <span>
                        Requested:{' '}
                        <strong className="text-brand-navy">
                          {req.requested_quantity} {req.quantity_unit}
                        </strong>
                      </span>
                      {req.beneficiary_count != null && (
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-brand-teal" />
                          {req.beneficiary_count} beneficiaries
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-brand-blue" />
                        {req.preferred_pickup_time}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-brand-teal" />
                        {req.pickup_city}
                      </span>
                    </div>

                    {req.purpose && (
                      <p className="text-xs text-brand-navy">
                        <strong>Purpose:</strong> {req.purpose}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {(req.payment_status === 'pending' || req.payment_status === 'failed') &&
                      (req.status === 'accepted' || req.status === 'ready_for_pickup') && (
                        <Link
                          to="/wallet"
                          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-cerulean px-4 text-xs font-semibold text-white hover:bg-brand-blue"
                        >
                          Pay into Escrow
                        </Link>
                      )}
                    {canScanQr && (
                      <Link
                        to="/pickup/scan"
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-teal px-4 text-xs font-semibold text-white hover:bg-[#00917B]"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        Scan Pickup QR
                      </Link>
                    )}
                    {canCancel && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busyId === req.id}
                        leftIcon={<XCircle className="h-3.5 w-3.5 text-red-600" />}
                        onClick={() => void handleCancel(req)}
                      >
                        Cancel Request
                      </Button>
                    )}
                  </div>
                </div>

                {isUnlocked && req.pickup_address ? (
                  <div className="rounded-2xl border border-[#cdece5] bg-surplusly-mint-card p-3.5 text-xs">
                    <p className="font-extrabold text-[#007B68]">Pickup Details Unlocked</p>
                    <p className="mt-1 font-semibold text-brand-navy">{req.pickup_address}</p>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-muted">
                      <Phone className="h-3.5 w-3.5 text-brand-teal" />
                      {req.contact_name} · {req.contact_phone}
                    </p>
                    {req.collection_instructions && (
                      <p className="mt-1 text-muted">
                        Instructions: {req.collection_instructions}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                    <Lock className="h-3 w-3 text-brand-blue" />
                    Pickup address stays masked until donor acceptance.
                  </p>
                )}

                {req.rejection_reason && (
                  <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    <strong>Rejection Reason:</strong> {req.rejection_reason}
                  </p>
                )}

                <p className="text-[11px] text-muted">
                  Submitted: {formatDateShort(req.created_at)}
                </p>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

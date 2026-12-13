import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Flag,
  Lock,
  MapPin,
  Phone,
  ShieldCheck,
  Users,
  Loader2,
} from 'lucide-react';
import { ReportModal } from '@/components/reports/ReportModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { VerificationGateNotice } from '@/components/organization/VerificationGateNotice';
import { useAuth } from '@/contexts/AuthContext';
import { formatActionLabel, formatDateShort, formatINR } from '@/lib/dashboardService';
import { getDonationMediaUrl } from '@/lib/donationService';
import { fetchDonationDetailSafe, submitDonationRequest } from '@/lib/requestService';
import {
  canAccessReceiverActions,
  isOrganizationReceiver,
} from '@/lib/roleUtils';
import { CATEGORY_META, isFoodCategory } from '@/lib/validation/donationSchemas';
import { buildDonationRequestSchema } from '@/lib/validation/requestSchemas';
import type { DonationDetailSafe } from '@/types/database';

export const DonationDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile, organization } = useAuth();

  const [detail, setDetail] = useState<DonationDetailSafe | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [requestedQuantity, setRequestedQuantity] = useState('1');
  const [beneficiaryCount, setBeneficiaryCount] = useState('');
  const [purpose, setPurpose] = useState('');
  const [preferredPickupTime, setPreferredPickupTime] = useState('');
  const [note, setNote] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitBanner, setSubmitBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const orgGateBlocked =
    isOrganizationReceiver(profile, organization) &&
    !canAccessReceiverActions(profile, organization);
  const canRequestRole = canAccessReceiverActions(profile, organization);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    if (orgGateBlocked) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDonationDetailSafe(id);
      setDetail(data);
      setPreferredPickupTime((prev) => prev || data.pickup_timings || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load donation details.');
    } finally {
      setLoading(false);
    }
  }, [id, orgGateBlocked]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleOpenConfirmation = (event: React.FormEvent) => {
    event.preventDefault();
    if (!detail) return;
    setSubmitBanner(null);

    const schema = buildDonationRequestSchema(detail.quantity_remaining);
    const parsed = schema.safeParse({
      requested_quantity: requestedQuantity,
      beneficiary_count: beneficiaryCount,
      purpose,
      preferred_pickup_time: preferredPickupTime,
      note,
    });

    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    setConfirmOpen(true);
  };

  const handleConfirmSubmit = async () => {
    if (!detail) return;
    setSubmitting(true);
    setSubmitBanner(null);
    try {
      await submitDonationRequest({
        donationId: detail.id,
        requestedQuantity: Number(requestedQuantity),
        beneficiaryCount: Number(beneficiaryCount),
        purpose,
        preferredPickupTime,
        note,
      });
      setConfirmOpen(false);
      navigate('/requests', {
        replace: true,
        state: { requestedTitle: detail.title },
      });
    } catch (err) {
      setConfirmOpen(false);
      setSubmitBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not submit donation request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (orgGateBlocked) {
    return (
      <div className="space-y-4">
        <Link
          to="/discover"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-blue hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Nearby Donations
        </Link>
        <VerificationGateNotice organization={organization} />
      </div>
    );
  }

  if (loading) {
    return (
      <Card padding="lg">
        <div className="flex items-center gap-3 text-sm font-semibold text-brand-navy">
          <Loader2 className="h-5 w-5 animate-spin text-brand-blue" />
          Loading donation details...
        </div>
      </Card>
    );
  }

  if (error || !detail) {
    return (
      <Card padding="lg" className="border-red-200">
        <div className="flex items-start gap-2.5 text-xs text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-bold">Unable to open donation</p>
            <p className="mt-1">{error ?? 'Donation not found.'}</p>
          </div>
        </div>
        <div className="mt-4">
          <Link
            to="/discover"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border-subtle bg-white px-4 text-xs font-semibold text-brand-navy"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Nearby Donations
          </Link>
        </div>
      </Card>
    );
  }

  const food = isFoodCategory(detail.category);
  const hasActiveRequest =
    detail.my_request_status === 'pending' || detail.my_request_status === 'accepted';
  const canRequest =
    canRequestRole &&
    detail.donor_id !== profile?.id &&
    detail.status === 'active' &&
    detail.quantity_remaining > 0 &&
    !hasActiveRequest;

  const images = (detail.media_items ?? []).filter((m) => m.media_type === 'image');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/discover"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-blue hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Nearby Donations
        </Link>
        <div className="flex items-center gap-2">
          <Badge variant="neutral">{CATEGORY_META[detail.category].label}</Badge>
          {detail.donor_id !== profile?.id && (
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Flag className="h-3.5 w-3.5 text-red-600" />}
              onClick={() => setReportOpen(true)}
            >
              Report
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Donation Information */}
        <div className="space-y-6 xl:col-span-7">
          <Card padding="lg" className="space-y-4">
            {images.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {images.map((img) => (
                  <img
                    key={img.id}
                    src={getDonationMediaUrl(img.storage_path)}
                    alt={detail.title}
                    className="h-32 w-full rounded-2xl border border-border-subtle object-cover"
                  />
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-2xl font-extrabold text-brand-navy">{detail.title}</h1>
                <p className="mt-1 text-xs text-muted">
                  Shared by <strong className="text-brand-navy">{detail.donor_name || 'Verified Donor'}</strong> ·
                  Trust Score <strong className="text-brand-navy">{detail.donor_trust_score}/100</strong>
                </p>
              </div>
              <Badge variant={food || detail.pricing_type === 'free' ? 'mint' : 'blue'}>
                {food || detail.pricing_type === 'free'
                  ? 'Always Free'
                  : formatINR(Number(detail.price_amount))}
              </Badge>
            </div>

            <p className="text-sm leading-relaxed text-muted">{detail.description}</p>

            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-border-subtle bg-surface-subtle p-4 text-xs sm:grid-cols-2">
              <div>
                <span className="text-muted">Available Quantity</span>
                <p className="mt-0.5 font-extrabold text-brand-navy">
                  {detail.quantity_remaining} / {detail.quantity_total} {detail.quantity_unit}
                </p>
              </div>
              <div>
                <span className="text-muted">Available Until</span>
                <p className="mt-0.5 inline-flex items-center gap-1 font-bold text-brand-navy">
                  <Clock className="h-3.5 w-3.5 text-brand-blue" />
                  {formatDateShort(detail.expires_at)}
                </p>
              </div>
              <div>
                <span className="text-muted">Area / City</span>
                <p className="mt-0.5 inline-flex items-center gap-1 font-bold text-brand-navy">
                  <MapPin className="h-3.5 w-3.5 text-brand-teal" />
                  {detail.pickup_city} ({detail.pickup_pincode})
                </p>
              </div>
              <div>
                <span className="text-muted">Pickup Timings</span>
                <p className="mt-0.5 font-bold text-brand-navy">{detail.pickup_timings}</p>
              </div>
            </div>

            {/* Category Safety / Item Details */}
            {detail.category_details && Object.keys(detail.category_details).length > 0 && (
              <div>
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-muted">
                  Category Safety &amp; Item Details
                </h2>
                <dl className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {Object.entries(detail.category_details)
                    .filter(([, val]) => val !== '' && val !== null && val !== undefined)
                    .map(([k, val]) => (
                      <div
                        key={k}
                        className="rounded-xl border border-border-subtle bg-white px-3 py-2 text-xs"
                      >
                        <dt className="text-[11px] text-muted">{formatActionLabel(k)}</dt>
                        <dd className="mt-0.5 font-bold text-brand-navy">{String(val)}</dd>
                      </div>
                    ))}
                </dl>
              </div>
            )}

            {/* PII Privacy Box */}
            {detail.pickup_address ? (
              <div className="rounded-2xl border border-[#cdece5] bg-surplusly-mint-card p-4 text-xs">
                <p className="font-extrabold text-[#007B68]">
                  Pickup Contact Unlocked (Request Accepted)
                </p>
                <p className="mt-1 font-semibold text-brand-navy">{detail.pickup_address}</p>
                <p className="mt-1 inline-flex items-center gap-1.5 text-muted">
                  <Phone className="h-3.5 w-3.5 text-brand-teal" />
                  {detail.contact_name} · {detail.contact_phone}
                </p>
                {detail.collection_instructions && (
                  <p className="mt-1 text-muted">Note: {detail.collection_instructions}</p>
                )}
              </div>
            ) : (
              <div className="flex items-start gap-2.5 rounded-2xl border border-border-subtle bg-surface-subtle p-4 text-xs text-muted">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-brand-blue" />
                <span>
                  Exact pickup street address and donor contact phone stay hidden until the donor
                  accepts your request.
                </span>
              </div>
            )}
          </Card>
        </div>

        {/* Right: Request Submission Form */}
        <div className="xl:col-span-5">
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-brand-teal" />
              <h2 className="text-base font-extrabold text-brand-navy">
                Request Surplus Items
              </h2>
            </div>

            {submitBanner && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{submitBanner.text}</span>
              </div>
            )}

            {hasActiveRequest ? (
              <div className="space-y-3 rounded-2xl border border-brand-blue/20 bg-brand-blue-soft/50 p-4 text-xs">
                <div className="flex items-center gap-2 font-bold text-brand-navy">
                  <CheckCircle2 className="h-4 w-4 text-brand-blue" />
                  Active Request Already Submitted ({detail.my_request_status})
                </div>
                <p className="text-muted">
                  Duplicate active requests for the same donation are prevented. Track or manage
                  your request on My Requests.
                </p>
                <Link
                  to="/requests"
                  className="inline-flex h-9 items-center rounded-full bg-brand-cerulean px-4 text-xs font-semibold text-white"
                >
                  View My Requests
                </Link>
              </div>
            ) : !canRequestRole ? (
              <p className="rounded-xl border border-border-subtle bg-surface-subtle p-4 text-xs text-muted">
                Only verified Receiver Organizations, Individual Receivers, or Donor accounts with
                Receiver capability can submit donation requests.
              </p>
            ) : detail.donor_id === profile?.id ? (
              <p className="rounded-xl border border-border-subtle bg-surface-subtle p-4 text-xs text-muted">
                You cannot submit a request on your own donation listing.
              </p>
            ) : detail.quantity_remaining <= 0 || detail.status !== 'active' ? (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs font-semibold text-amber-800">
                All quantities for this listing have already been reserved or closed.
              </p>
            ) : (
              <form onSubmit={handleOpenConfirmation} className="space-y-3.5" noValidate>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label={`Requested Quantity (${detail.quantity_unit}) *`}
                    type="number"
                    min={0.1}
                    max={detail.quantity_remaining}
                    step="any"
                    value={requestedQuantity}
                    onChange={(e) => setRequestedQuantity(e.target.value)}
                    error={fieldErrors.requested_quantity}
                    hint={`Max ${detail.quantity_remaining} ${detail.quantity_unit}`}
                  />
                  <Input
                    label="Beneficiary Count *"
                    type="number"
                    min={1}
                    placeholder="e.g. 30"
                    value={beneficiaryCount}
                    onChange={(e) => setBeneficiaryCount(e.target.value)}
                    error={fieldErrors.beneficiary_count}
                    leftIcon={<Users className="h-3.5 w-3.5" />}
                  />
                </div>

                <Input
                  label="Purpose *"
                  placeholder="e.g. Shelter dinner distribution"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  error={fieldErrors.purpose}
                />

                <Input
                  label="Preferred Pickup Time *"
                  placeholder={detail.pickup_timings}
                  value={preferredPickupTime}
                  onChange={(e) => setPreferredPickupTime(e.target.value)}
                  error={fieldErrors.preferred_pickup_time}
                />

                <div>
                  <label htmlFor="req-note" className="mb-1.5 block text-xs font-semibold text-brand-navy">
                    Optional Message to Donor
                  </label>
                  <textarea
                    id="req-note"
                    rows={3}
                    maxLength={300}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Share pickup vehicle details or coordination notes..."
                    className="w-full rounded-xl border border-border-subtle bg-white p-3 text-sm text-brand-navy placeholder:text-muted/75 focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/15"
                  />
                  {fieldErrors.note && (
                    <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.note}</p>
                  )}
                </div>

                <Button type="submit" variant="teal" size="lg" fullWidth disabled={!canRequest}>
                  Review &amp; Submit Request
                </Button>
              </form>
            )}
          </Card>
        </div>
      </div>

      {/* Request Submission Confirmation Modal */}
      <Modal
        isOpen={confirmOpen}
        onClose={() => !submitting && setConfirmOpen(false)}
        title="Confirm Donation Request"
        subtitle="Review details before sending your request to the donor."
      >
        <div className="space-y-4 text-xs">
          <div className="space-y-1.5 rounded-2xl border border-border-subtle bg-surface-subtle p-4">
            <p className="font-extrabold text-brand-navy">{detail.title}</p>
            <p className="text-muted">
              Quantity:{' '}
              <strong className="text-brand-navy">
                {requestedQuantity} {detail.quantity_unit}
              </strong>
            </p>
            <p className="text-muted">
              Beneficiaries: <strong className="text-brand-navy">{beneficiaryCount}</strong>
            </p>
            <p className="text-muted">
              Purpose: <strong className="text-brand-navy">{purpose}</strong>
            </p>
            <p className="text-muted">
              Pickup Time: <strong className="text-brand-navy">{preferredPickupTime}</strong>
            </p>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={() => setConfirmOpen(false)}
            >
              Edit
            </Button>
            <Button
              variant="teal"
              size="sm"
              disabled={submitting}
              onClick={() => void handleConfirmSubmit()}
            >
              {submitting ? 'Submitting...' : 'Confirm Request'}
            </Button>
          </div>
        </div>
      </Modal>

      <ReportModal
        isOpen={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="donation"
        targetId={detail.id}
        targetTitle={detail.title}
      />
    </div>
  );
};

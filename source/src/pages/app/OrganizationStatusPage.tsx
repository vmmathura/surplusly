import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { SurpluslyLogo } from '@/components/brand/SurpluslyLogo';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/contexts/AuthContext';
import { formatDateShort } from '@/lib/dashboardService';
import {
  fetchMyOrganizationWithDocs,
  getSignedOrgDocumentUrl,
} from '@/lib/organizationService';
import { getOrgStatusPresentation } from '@/lib/validation/organizationSchemas';
import type { OrganizationDocumentRow, OrganizationRow } from '@/types/database';

export const OrganizationStatusPage: React.FC = () => {
  const { user } = useAuth();
  const [org, setOrg] = useState<OrganizationRow | null>(null);
  const [docs, setDocs] = useState<OrganizationDocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    fetchMyOrganizationWithDocs(user.id)
      .then((res) => {
        setOrg(res.organization);
        setDocs(res.documents);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load verification status.');
      })
      .finally(() => setLoading(false));
  }, [user]);

  const status = org?.verification_status ?? 'not_submitted';
  const statusInfo = getOrgStatusPresentation(status);

  const steps = [
    {
      label: 'Organization Profile Created',
      done: Boolean(org),
      timestamp: org?.created_at ? formatDateShort(org.created_at) : 'Pending',
    },
    {
      label: 'Required Private Documents Uploaded',
      done:
        docs.some((d) => d.doc_type === 'gov_registration') &&
        docs.some((d) => d.doc_type === 'authorization_proof'),
      timestamp: docs.length > 0 ? `${docs.length} file(s) uploaded` : 'Required',
    },
    {
      label: 'Submitted for Manual Admin Review',
      done: ['pending', 'under_review', 'approved', 'rejected'].includes(status),
      timestamp: org?.submitted_at ? formatDateShort(org.submitted_at) : 'Not submitted',
    },
    {
      label:
        status === 'rejected'
          ? 'Review Decision: Rejected'
          : status === 'under_review'
            ? 'Admin Review In Progress'
            : 'Verified & Active',
      done: status === 'approved',
      timestamp:
        status === 'approved' && org?.verified_at
          ? formatDateShort(org.verified_at)
          : status === 'rejected' && org?.reviewed_at
            ? formatDateShort(org.reviewed_at)
            : status === 'under_review'
              ? 'Under Review'
              : 'Awaiting Admin Approval',
    },
  ];

  const handleOpenDoc = async (path: string) => {
    try {
      const url = await getSignedOrgDocumentUrl(path, 120);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open signed document link.');
    }
  };

  if (loading) {
    return (
      <Card padding="lg">
        <div className="flex items-center gap-3 text-sm font-semibold text-brand-navy">
          <Loader2 className="h-5 w-5 animate-spin text-brand-blue" />
          Loading verification status...
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card variant="mint" padding="lg">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <SurpluslyLogo size="sm" className="mr-1 rounded-xl border border-border-subtle bg-[#F2F7FA] p-1" />
              <Badge variant={statusInfo.badgeVariant}>{statusInfo.label}</Badge>
              {org && <Badge variant="neutral">{org.registration_number}</Badge>}
            </div>
            <h1 className="mt-3 text-2xl font-extrabold text-brand-navy">
              {org ? org.name : 'Verification Status'}
            </h1>
            <p className="mt-1 text-sm text-muted">{statusInfo.description}</p>
          </div>

          <Link
            to="/organization/verification"
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-brand-cerulean px-5 text-xs font-semibold text-white shadow-cta hover:bg-brand-blue"
          >
            {status === 'rejected' ? 'Fix & Resubmit' : org ? 'View Application' : 'Start Registration'}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </Card>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {status === 'rejected' && org?.rejection_reason && (
        <Card padding="md" className="border-red-200 bg-red-50/70">
          <p className="text-xs font-extrabold text-red-800">Rejection Reason</p>
          <p className="mt-1 text-xs leading-relaxed text-red-700">{org.rejection_reason}</p>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card padding="lg" className="lg:col-span-7">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-brand-blue" />
            <h2 className="text-base font-extrabold text-brand-navy">Verification Timeline</h2>
          </div>

          <ol className="mt-5 space-y-4">
            {steps.map((step, index) => (
              <li
                key={step.label}
                className="flex items-start justify-between gap-3 rounded-2xl border border-border-subtle bg-surface-subtle p-4"
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      step.done
                        ? 'bg-brand-mint-soft text-brand-teal'
                        : 'bg-white text-muted border border-border-subtle'
                    }`}
                  >
                    {step.done ? <CheckCircle2 className="h-4 w-4" /> : index + 1}
                  </span>
                  <div>
                    <p className="text-xs font-bold text-brand-navy">{step.label}</p>
                    <p className="mt-0.5 text-[11px] text-muted">{step.timestamp}</p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </Card>

        <div className="space-y-6 lg:col-span-5">
          <Card padding="lg">
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-5 w-5 text-brand-teal" />
              <h2 className="text-base font-extrabold text-brand-navy">Submitted Documents</h2>
            </div>

            {docs.length === 0 ? (
              <p className="mt-3 text-xs text-muted">No verification documents uploaded yet.</p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {docs.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-subtle p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-brand-navy">{doc.file_name}</p>
                      <p className="text-[11px] text-muted">
                        {doc.doc_type.replace(/_/g, ' ')} · {(doc.size_bytes / 1024).toFixed(0)} KB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleOpenDoc(doc.storage_path)}
                      className="inline-flex shrink-0 items-center gap-1 font-bold text-brand-blue hover:underline"
                    >
                      Open
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card padding="lg">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-brand-blue" />
              <h2 className="text-sm font-extrabold text-brand-navy">Receiver Permissions</h2>
            </div>
            <ul className="mt-3 space-y-2 text-xs text-muted">
              <li>
                • Browse public metadata &amp; manage verification:{' '}
                <strong className="text-brand-navy">Available</strong>
              </li>
              <li>
                • Claim surplus food &amp; restricted donations:{' '}
                <strong className={status === 'approved' ? 'text-[#007B68]' : 'text-amber-700'}>
                  {status === 'approved' ? 'Unlocked' : 'Locked until Verified'}
                </strong>
              </li>
              <li>
                • Receive 15 km alerts &amp; charitable money donations:{' '}
                <strong className={status === 'approved' ? 'text-[#007B68]' : 'text-amber-700'}>
                  {status === 'approved' ? 'Unlocked' : 'Locked until Verified'}
                </strong>
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
};

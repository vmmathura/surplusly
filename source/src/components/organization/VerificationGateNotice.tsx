import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { getOrgStatusPresentation } from '@/lib/validation/organizationSchemas';
import type { OrganizationSummary } from '@/types/database';

interface VerificationGateNoticeProps {
  organization: OrganizationSummary | null;
  compact?: boolean;
}

export const VerificationGateNotice: React.FC<VerificationGateNoticeProps> = ({
  organization,
  compact = false,
}) => {
  const status = organization?.verification_status ?? 'not_submitted';
  const presentation = getOrgStatusPresentation(status);
  const isApproved = status === 'approved';
  const isRejected = status === 'rejected';

  return (
    <Card
      padding={compact ? 'md' : 'lg'}
      className={
        isApproved
          ? 'border-[#cdece5] bg-surplusly-mint-card'
          : isRejected
            ? 'border-red-200 bg-red-50/75'
            : 'border-amber-200 bg-amber-50/75'
      }
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm">
            {isApproved ? (
              <ShieldCheck className="h-5 w-5 text-brand-teal" />
            ) : status === 'under_review' || status === 'pending' ? (
              <Clock className="h-5 w-5 text-brand-blue" />
            ) : (
              <AlertTriangle
                className={`h-5 w-5 ${isRejected ? 'text-red-600' : 'text-amber-600'}`}
              />
            )}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-extrabold text-brand-navy">
                {organization
                  ? `${organization.name} (${organization.org_type})`
                  : 'Organization Verification Required'}
              </h2>
              <Badge variant={presentation.badgeVariant}>{presentation.label}</Badge>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {presentation.description}
            </p>
            {isRejected && organization?.rejection_reason && (
              <p className="mt-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700">
                Rejection Reason: {organization.rejection_reason}
              </p>
            )}
            {!isApproved && (
              <p className="mt-1.5 text-[11px] font-semibold text-brand-navy/80">
                Restricted actions locked until Verified: claiming surplus food/donations,
                15 km nearby match broadcasts, and receiving charitable funds.
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link
            to="/organization/status"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border-subtle bg-white px-4 text-xs font-semibold text-brand-navy hover:bg-surface-canvas"
          >
            Track Status
          </Link>
          <Link
            to="/organization/verification"
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-cerulean px-4 text-xs font-semibold text-white shadow-cta hover:bg-brand-blue"
          >
            {isApproved ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                View Application
              </>
            ) : (
              <>
                {isRejected ? 'Fix & Resubmit' : organization ? 'Open Application' : 'Register Organization'}
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </Link>
        </div>
      </div>
    </Card>
  );
};

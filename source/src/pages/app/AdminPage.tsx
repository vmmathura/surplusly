import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Flag,
  HandHeart,
  Loader2,
  ScrollText,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import {
  AdminAuditLogsPanel,
  AdminDonationsModerationPanel,
  AdminReportsQueuePanel,
} from '@/components/admin/AdminModerationAndReports';
import { AdminOverviewAnalytics } from '@/components/admin/AdminOverviewAnalytics';
import { AdminPaymentsPanel } from '@/components/admin/AdminPaymentsPanel';
import { SurpluslyLogo } from '@/components/brand/SurpluslyLogo';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { adminSetUserRestriction } from '@/lib/adminService';
import {
  fetchAdminOrganizationQueue,
  getSignedOrgDocumentUrl,
  reviewOrganizationAsAdmin,
  type AdminOrganizationQueueItem,
} from '@/lib/organizationService';
import { getOrgStatusPresentation } from '@/lib/validation/organizationSchemas';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/types/database';

type AdminTab =
  | 'overview'
  | 'verifications'
  | 'donations'
  | 'reports'
  | 'payments'
  | 'users'
  | 'audit';
type OrgFilter = 'actionable' | 'approved' | 'rejected' | 'all';

export const AdminPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AdminTab>('verifications');
  const [orgFilter, setOrgFilter] = useState<OrgFilter>('actionable');

  const [orgs, setOrgs] = useState<AdminOrganizationQueueItem[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [rejectingOrgId, setRejectingOrgId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [processingOrgId, setProcessingOrgId] = useState<string | null>(null);

  const [restrictingUserId, setRestrictingUserId] = useState<string | null>(null);
  const [restrictionReason, setRestrictionReason] = useState('');
  const [processingUserId, setProcessingUserId] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [orgQueue, profilesRes] = await Promise.all([
        fetchAdminOrganizationQueue(),
        supabase
          .from('profiles')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      if (profilesRes.error) throw new Error(profilesRes.error.message);
      setOrgs(orgQueue);
      setProfiles(profilesRes.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin console.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const filteredOrgs = useMemo(() => {
    return orgs.filter((org) => {
      if (orgFilter === 'actionable') {
        return org.verification_status === 'pending' || org.verification_status === 'under_review';
      }
      if (orgFilter === 'approved') return org.verification_status === 'approved';
      if (orgFilter === 'rejected') return org.verification_status === 'rejected';
      return true;
    });
  }, [orgFilter, orgs]);

  const actionableCount = useMemo(
    () =>
      orgs.filter(
        (o) => o.verification_status === 'pending' || o.verification_status === 'under_review'
      ).length,
    [orgs]
  );

  const handlePreviewDoc = async (storagePath: string) => {
    setActionBanner(null);
    try {
      const url = await getSignedOrgDocumentUrl(storagePath, 120);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to open signed URL.',
      });
    }
  };

  const handleReviewDecision = async (
    orgId: string,
    decision: 'under_review' | 'approved' | 'rejected',
    reason?: string
  ) => {
    setActionBanner(null);
    setProcessingOrgId(orgId);
    try {
      const updated = await reviewOrganizationAsAdmin({ orgId, decision, reason });
      setOrgs((prev) =>
        prev.map((item) => (item.id === orgId ? { ...item, ...updated } : item))
      );
      setRejectingOrgId(null);
      setRejectionReason('');
      setActionBanner({
        type: 'success',
        text: `${updated.name} marked as ${getOrgStatusPresentation(updated.verification_status).label}.`,
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to submit verification decision.',
      });
    } finally {
      setProcessingOrgId(null);
    }
  };

  const handleToggleUserRestriction = async (
    targetUser: Profile,
    nextSuspended: boolean,
  ) => {
    setActionBanner(null);
    if (restrictionReason.trim().length < 3) {
      setActionBanner({
        type: 'error',
        text: 'Provide a clear reason before restricting or reinstating an account.',
      });
      return;
    }

    setProcessingUserId(targetUser.id);
    try {
      const updated = await adminSetUserRestriction({
        userId: targetUser.id,
        isSuspended: nextSuspended,
        reason: restrictionReason.trim(),
      });
      setProfiles((prev) =>
        prev.map((item) => (item.id === targetUser.id ? updated : item)),
      );
      setRestrictingUserId(null);
      setRestrictionReason('');
      setActionBanner({
        type: 'success',
        text: `${updated.full_name || updated.email} marked as ${updated.is_suspended ? 'Suspended' : 'Active'}.`,
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update user status.',
      });
    } finally {
      setProcessingUserId(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card variant="navy" padding="lg">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="shrink-0 rounded-xl bg-[#F2F7FA] p-1.5 shadow-sm">
              <SurpluslyLogo size="sm" />
            </div>
            <div>
              <h1 className="flex items-center gap-2 text-xl font-extrabold text-white">
                <ShieldCheck className="h-5 w-5 text-brand-teal" />
                Admin Moderation Console
              </h1>
              <p className="text-xs text-slate-300">
                Manual organization document review &amp; user directory protected by Supabase RLS.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'overview'
                  ? 'bg-brand-teal text-white'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Overview &amp; Analytics
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('verifications')}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'verifications'
                  ? 'bg-brand-teal text-white'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Org Verifications ({actionableCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('donations')}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'donations'
                  ? 'bg-brand-teal text-white'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <HandHeart className="h-3.5 w-3.5" />
              Donations
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'reports'
                  ? 'bg-brand-teal text-white'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <Flag className="h-3.5 w-3.5" />
              Safety Reports
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('payments')}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'payments'
                  ? 'bg-brand-teal text-white'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <CreditCard className="h-3.5 w-3.5" />
              Payments &amp; Payouts
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'users'
                  ? 'bg-brand-teal text-white'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Users ({profiles.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('audit')}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'audit'
                  ? 'bg-brand-teal text-white'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <ScrollText className="h-3.5 w-3.5" />
              Action History
            </button>
          </div>
        </div>
      </Card>

      {actionBanner && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border p-4 text-xs font-medium ${
            actionBanner.type === 'success'
              ? 'border-[#cdece5] bg-brand-mint-soft text-[#007B68]'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {actionBanner.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{actionBanner.text}</span>
        </div>
      )}

      {loading ? (
        <Card padding="lg">
          <div className="flex items-center gap-2 text-xs text-muted">
            <Loader2 className="h-4 w-4 animate-spin text-brand-blue" />
            Loading admin data from Supabase...
          </div>
        </Card>
      ) : error ? (
        <Card padding="lg" className="border-red-200">
          <div className="flex items-start gap-2 text-xs text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        </Card>
      ) : activeTab === 'overview' ? (
        <AdminOverviewAnalytics />
      ) : activeTab === 'donations' ? (
        <AdminDonationsModerationPanel />
      ) : activeTab === 'reports' ? (
        <AdminReportsQueuePanel />
      ) : activeTab === 'payments' ? (
        <AdminPaymentsPanel />
      ) : activeTab === 'audit' ? (
        <AdminAuditLogsPanel />
      ) : activeTab === 'verifications' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'actionable', label: `Pending / Under Review (${actionableCount})` },
                { id: 'approved', label: 'Verified' },
                { id: 'rejected', label: 'Rejected' },
                { id: 'all', label: `All (${orgs.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setOrgFilter(tab.id)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                  orgFilter === tab.id
                    ? 'bg-brand-cerulean text-white'
                    : 'border border-border-subtle bg-white text-brand-navy hover:bg-surface-canvas'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filteredOrgs.length === 0 ? (
            <Card padding="lg">
              <p className="text-xs text-muted">
                No organizations in this verification filter.
              </p>
            </Card>
          ) : (
            <div className="space-y-4">
              {filteredOrgs.map((org) => {
                const statusInfo = getOrgStatusPresentation(org.verification_status);
                const isRejecting = rejectingOrgId === org.id;
                const isBusy = processingOrgId === org.id;

                return (
                  <Card key={org.id} padding="lg">
                    <div className="flex flex-col justify-between gap-4 border-b border-border-subtle pb-4 sm:flex-row sm:items-start">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-extrabold text-brand-navy">{org.name}</h2>
                          <Badge variant={statusInfo.badgeVariant}>{statusInfo.label}</Badge>
                          <Badge variant="neutral">{org.org_type}</Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted">
                          Reg No: <strong className="text-brand-navy">{org.registration_number}</strong>
                          {org.year_established ? ` · Est. ${org.year_established}` : ''} ·{' '}
                          {org.official_email} · {org.phone}
                        </p>
                        <p className="mt-1 text-xs text-muted">
                          Authorized: <strong className="text-brand-navy">{org.authorized_person}</strong> ·{' '}
                          {org.address}, {org.pincode}
                          {org.latitude != null && org.longitude != null
                            ? ` (${org.latitude.toFixed(4)}, ${org.longitude.toFixed(4)})`
                            : ''}
                        </p>
                        {org.rejection_reason && (
                          <p className="mt-2 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700">
                            Rejection Reason: {org.rejection_reason}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap gap-2">
                        {org.verification_status === 'pending' && (
                          <Button
                            variant="outline"
                            size="sm"
                            leftIcon={<Clock className="h-3.5 w-3.5" />}
                            disabled={isBusy}
                            onClick={() => void handleReviewDecision(org.id, 'under_review')}
                          >
                            Mark Under Review
                          </Button>
                        )}
                        {org.verification_status !== 'approved' && (
                          <Button
                            variant="teal"
                            size="sm"
                            leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                            disabled={isBusy}
                            onClick={() => void handleReviewDecision(org.id, 'approved')}
                          >
                            Approve (Verify)
                          </Button>
                        )}
                        {org.verification_status !== 'rejected' && (
                          <Button
                            variant="outline"
                            size="sm"
                            leftIcon={<XCircle className="h-3.5 w-3.5 text-red-600" />}
                            disabled={isBusy}
                            onClick={() => {
                              setRejectingOrgId(isRejecting ? null : org.id);
                              setRejectionReason('');
                            }}
                          >
                            Reject
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Private KYC Document Signed Links */}
                    <div className="mt-4">
                      <p className="text-xs font-bold text-brand-navy">
                        Private Verification Documents ({org.documents.length})
                      </p>
                      {org.documents.length === 0 ? (
                        <p className="mt-1 text-xs text-amber-700">No private documents attached.</p>
                      ) : (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {org.documents.map((doc) => (
                            <button
                              key={doc.id}
                              type="button"
                              onClick={() => void handlePreviewDoc(doc.storage_path)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-subtle px-3 py-1.5 text-xs font-semibold text-brand-blue hover:bg-brand-blue-soft"
                            >
                              {doc.doc_type.replace(/_/g, ' ')}: {doc.file_name}
                              <ExternalLink className="h-3 w-3" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {isRejecting && (
                      <div className="mt-4 space-y-3 rounded-2xl border border-red-200 bg-red-50/70 p-4">
                        <Input
                          label="Mandatory Rejection Reason *"
                          placeholder="Explain what needs to be corrected before resubmission..."
                          value={rejectionReason}
                          onChange={(e) => setRejectionReason(e.target.value)}
                        />
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setRejectingOrgId(null)}
                          >
                            Cancel
                          </Button>
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={isBusy || rejectionReason.trim().length === 0}
                            onClick={() =>
                              void handleReviewDecision(org.id, 'rejected', rejectionReason)
                            }
                          >
                            Confirm Rejection
                          </Button>
                        </div>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <Card padding="lg">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-brand-blue" />
            <h2 className="text-base font-extrabold text-brand-navy">
              Registered Profiles ({profiles.length})
            </h2>
          </div>

          {profiles.length === 0 ? (
            <p className="mt-4 text-xs text-muted">No profiles returned.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-xs">
                <thead>
                  <tr className="border-b border-border-subtle text-muted">
                    <th className="pb-2.5 font-semibold">User</th>
                    <th className="pb-2.5 font-semibold">Role</th>
                    <th className="pb-2.5 font-semibold">City</th>
                    <th className="pb-2.5 font-semibold">Trust</th>
                    <th className="pb-2.5 font-semibold">Status</th>
                    <th className="pb-2.5 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {profiles.map((row) => (
                    <React.Fragment key={row.id}>
                      <tr>
                        <td className="py-3">
                          <p className="font-bold text-brand-navy">{row.full_name || 'Unnamed'}</p>
                          <p className="text-muted">{row.email}</p>
                        </td>
                        <td className="py-3">
                          <Badge
                            variant={
                              row.role === 'admin'
                                ? 'navy'
                                : row.role === 'receiver'
                                  ? 'mint'
                                  : 'blue'
                            }
                          >
                            {row.role}
                          </Badge>
                        </td>
                        <td className="py-3 text-muted">{row.default_city || '—'}</td>
                        <td className="py-3 font-semibold text-brand-navy">{row.trust_score}</td>
                        <td className="py-3">
                          <Badge variant={row.is_suspended ? 'red' : 'mint'}>
                            {row.is_suspended ? 'Suspended' : 'Active'}
                          </Badge>
                        </td>
                        <td className="py-3">
                          {row.role !== 'admin' && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setRestrictingUserId(
                                  restrictingUserId === row.id ? null : row.id,
                                );
                                setRestrictionReason('');
                              }}
                            >
                              {row.is_suspended ? 'Reinstate' : 'Restrict'}
                            </Button>
                          )}
                        </td>
                      </tr>
                      {restrictingUserId === row.id && (
                        <tr>
                          <td colSpan={6} className="bg-surface-subtle p-3">
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                              <div className="flex-1">
                                <Input
                                  label="Administrative Restriction Reason *"
                                  placeholder="Explain policy violation or reinstatement..."
                                  value={restrictionReason}
                                  onChange={(e) => setRestrictionReason(e.target.value)}
                                />
                              </div>
                              <Button
                                variant={row.is_suspended ? 'teal' : 'outline'}
                                size="sm"
                                className={
                                  row.is_suspended
                                    ? ''
                                    : 'border-red-200 text-red-700 hover:bg-red-50'
                                }
                                disabled={processingUserId === row.id}
                                onClick={() =>
                                  void handleToggleUserRestriction(row, !row.is_suspended)
                                }
                              >
                                Confirm {row.is_suspended ? 'Reinstatement' : 'Suspension'}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};

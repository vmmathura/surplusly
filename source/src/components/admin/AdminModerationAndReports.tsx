import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Flag,
  HandHeart,
  Loader2,
  ScrollText,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import {
  adminModerateDonation,
  adminResolveReport,
  fetchAdminAuditLogs,
  fetchAdminDonationsForModeration,
  fetchAdminReportsQueue,
  getSignedReportEvidenceUrl,
} from '@/lib/adminService';
import { CATEGORY_LABELS, formatDateShort, formatINR } from '@/lib/dashboardService';
import type {
  AdminAuditLogRow,
  AdminDonationModerationItem,
  AdminReportQueueItem,
} from '@/types/database';

export const AdminDonationsModerationPanel: React.FC = () => {
  const [donations, setDonations] = useState<AdminDonationModerationItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'flagged' | 'active' | 'removed'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadDonations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await fetchAdminDonationsForModeration();
      setDonations(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load donations queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDonations();
  }, [loadDonations]);

  const filtered = donations.filter((d) => {
    if (filter === 'flagged') return d.is_duplicate_flagged;
    if (filter === 'active') return d.status === 'active' || d.status === 'reserved';
    if (filter === 'removed') return d.status === 'removed';
    return true;
  });

  const handleModerate = async (
    donationId: string,
    decision: 'approve' | 'flag_duplicate' | 'remove',
  ) => {
    setBanner(null);
    if ((decision === 'flag_duplicate' || decision === 'remove') && reason.trim().length < 3) {
      setBanner({
        type: 'error',
        text: 'Please provide a clear moderation reason.',
      });
      return;
    }

    setBusyId(donationId);
    try {
      const updated = await adminModerateDonation({
        donationId,
        decision,
        reason: reason.trim() || 'Reviewed and cleared by Admin.',
      });
      setSelectedId(null);
      setReason('');
      setBanner({
        type: 'success',
        text: `Donation "${updated.title}" updated (${decision.replace('_', ' ')}).`,
      });
      await loadDonations();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Moderation failed.',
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
          Loading donations moderation queue...
        </div>
      </Card>
    );
  }

  if (error) {
    return (
      <Card padding="lg" className="border-red-200 text-xs text-red-700">
        {error}
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {banner && (
        <div
          role="status"
          className={`flex items-start gap-2 rounded-2xl border p-4 text-xs font-semibold ${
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
        {(
          [
            { id: 'all', label: `All (${donations.length})` },
            {
              id: 'flagged',
              label: `Flagged Duplicates (${donations.filter((d) => d.is_duplicate_flagged).length})`,
            },
            { id: 'active', label: 'Active' },
            { id: 'removed', label: 'Removed' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
              filter === tab.id
                ? 'bg-brand-cerulean text-white'
                : 'border border-border-subtle bg-white text-brand-navy'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <Card padding="lg" className="text-xs text-muted">
          No donations match this moderation filter.
        </Card>
      ) : (
        filtered.map((item) => (
          <Card key={item.id} padding="md" className="space-y-3 text-xs">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <HandHeart className="h-4 w-4 text-brand-blue" />
                  <h3 className="text-sm font-extrabold text-brand-navy">{item.title}</h3>
                  <Badge variant={item.status === 'removed' ? 'red' : 'mint'}>
                    {item.status}
                  </Badge>
                  {item.is_duplicate_flagged && (
                    <Badge variant="amber">Duplicate Flagged</Badge>
                  )}
                </div>
                <p className="mt-1 text-muted">
                  Donor: <strong className="text-brand-navy">{item.donor_name}</strong> ·{' '}
                  {CATEGORY_LABELS[item.category]} ·{' '}
                  {item.pricing_type === 'free' ? 'Always Free' : formatINR(item.price_amount)} ·{' '}
                  {item.pickup_city}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="teal"
                  size="sm"
                  disabled={busyId === item.id}
                  onClick={() => void handleModerate(item.id, 'approve')}
                >
                  Approve / Clear Flag
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedId(selectedId === item.id ? null : item.id)}
                >
                  Moderate
                </Button>
              </div>
            </div>

            {selectedId === item.id && (
              <div className="space-y-2 border-t border-border-subtle pt-3">
                <Input
                  label="Moderation Reason *"
                  placeholder="Explain duplicate flag or removal policy reason..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyId === item.id}
                    onClick={() => void handleModerate(item.id, 'flag_duplicate')}
                  >
                    Flag Duplicate
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="border-red-200 text-red-700 hover:bg-red-50"
                    disabled={busyId === item.id}
                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => void handleModerate(item.id, 'remove')}
                  >
                    Remove Listing
                  </Button>
                </div>
              </div>
            )}
          </Card>
        ))
      )}
    </div>
  );
};

export const AdminReportsQueuePanel: React.FC = () => {
  const [reports, setReports] = useState<AdminReportQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await fetchAdminReportsQueue();
      setReports(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load safety reports queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const handleOpenEvidence = async (path: string) => {
    setBanner(null);
    try {
      const url = await getSignedReportEvidenceUrl(path, 120);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to open private evidence URL.',
      });
    }
  };

  const handleDecision = async (
    reportId: string,
    status: 'investigating' | 'resolved' | 'dismissed',
  ) => {
    setBanner(null);
    if ((status === 'resolved' || status === 'dismissed') && resolutionNote.trim().length < 4) {
      setBanner({
        type: 'error',
        text: 'Resolution notes are required before resolving or dismissing a report.',
      });
      return;
    }

    setBusyId(reportId);
    try {
      const updated = await adminResolveReport({
        reportId,
        status,
        resolution: resolutionNote.trim() || undefined,
      });
      setSelectedId(null);
      setResolutionNote('');
      setBanner({
        type: 'success',
        text: `Report updated to ${updated.status} and logged to Admin Audit Trail.`,
      });
      await loadReports();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update safety report.',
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
          Loading Trust &amp; Safety reports...
        </div>
      </Card>
    );
  }

  if (error) {
    return (
      <Card padding="lg" className="border-red-200 text-xs text-red-700">
        {error}
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {banner && (
        <div
          role="status"
          className={`flex items-start gap-2 rounded-2xl border p-4 text-xs font-semibold ${
            banner.type === 'success'
              ? 'border-[#cdece5] bg-brand-mint-soft text-[#007B68]'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <span>{banner.text}</span>
        </div>
      )}

      {reports.length === 0 ? (
        <Card padding="lg" className="text-center text-xs text-muted">
          No safety reports in queue.
        </Card>
      ) : (
        reports.map((rpt) => {
          const isOpen = rpt.status === 'open' || rpt.status === 'investigating';
          return (
            <Card key={rpt.id} padding="md" className="space-y-3 text-xs">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Flag className="h-4 w-4 text-red-600" />
                    <span className="text-sm font-extrabold text-brand-navy">
                      {rpt.reason}
                    </span>
                    <Badge
                      variant={
                        rpt.status === 'resolved'
                          ? 'mint'
                          : rpt.status === 'dismissed'
                            ? 'neutral'
                            : 'red'
                      }
                    >
                      {rpt.status}
                    </Badge>
                    <Badge variant="navy">{rpt.target_type}</Badge>
                  </div>
                  <p className="mt-1 text-muted">
                    Target: <strong className="text-brand-navy">{rpt.target_label}</strong> · Submitted by{' '}
                    <strong>{rpt.reporter_alias}</strong> · {formatDateShort(rpt.created_at)}
                  </p>
                  <p className="mt-1.5 text-brand-navy">{rpt.description}</p>
                  {rpt.admin_resolution && (
                    <p className="mt-1.5 rounded-lg bg-surface-subtle p-2 text-[#007B68]">
                      Resolution: {rpt.admin_resolution}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  {rpt.evidence_path && (
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<ExternalLink className="h-3.5 w-3.5" />}
                      onClick={() => void handleOpenEvidence(rpt.evidence_path!)}
                    >
                      View Private Evidence
                    </Button>
                  )}
                  {isOpen && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => setSelectedId(selectedId === rpt.id ? null : rpt.id)}
                    >
                      Review Report
                    </Button>
                  )}
                </div>
              </div>

              {selectedId === rpt.id && isOpen && (
                <div className="space-y-3 border-t border-border-subtle pt-3">
                  <Input
                    label="Admin Resolution Notes *"
                    placeholder="Document investigation findings and action taken..."
                    value={resolutionNote}
                    onChange={(e) => setResolutionNote(e.target.value)}
                  />
                  <div className="flex flex-wrap gap-2">
                    {rpt.status === 'open' && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busyId === rpt.id}
                        onClick={() => void handleDecision(rpt.id, 'investigating')}
                      >
                        Mark Investigating
                      </Button>
                    )}
                    <Button
                      variant="teal"
                      size="sm"
                      disabled={busyId === rpt.id}
                      onClick={() => void handleDecision(rpt.id, 'resolved')}
                    >
                      Resolve Report
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-red-200 text-red-700 hover:bg-red-50"
                      disabled={busyId === rpt.id}
                      onClick={() => void handleDecision(rpt.id, 'dismissed')}
                    >
                      Dismiss
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          );
        })
      )}
    </div>
  );
};

export const AdminAuditLogsPanel: React.FC = () => {
  const [logs, setLogs] = useState<AdminAuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAdminAuditLogs()
      .then((rows) => setLogs(rows))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to load admin audit trail.'),
      )
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <Card padding="lg">
        <div className="flex items-center gap-2 text-xs text-muted">
          <Loader2 className="h-4 w-4 animate-spin text-brand-blue" />
          Loading append-only Admin action history...
        </div>
      </Card>
    );
  }

  if (error) {
    return (
      <Card padding="lg" className="border-red-200 text-xs text-red-700">
        {error}
      </Card>
    );
  }

  return (
    <Card padding="lg" className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ScrollText className="h-5 w-5 text-brand-blue" />
          <h2 className="text-base font-extrabold text-brand-navy">
            Admin Action History (Immutable Audit Log)
          </h2>
        </div>
        <Badge variant="navy">{logs.length} Entries</Badge>
      </div>

      {logs.length === 0 ? (
        <p className="text-xs text-muted">No admin actions recorded yet.</p>
      ) : (
        <div className="space-y-2.5 text-xs">
          {logs.map((entry) => (
            <div
              key={entry.id}
              className="flex flex-col justify-between gap-1 rounded-xl border border-border-subtle p-3 sm:flex-row sm:items-center"
            >
              <div>
                <p className="font-bold text-brand-navy">
                  {entry.action} · <span className="text-brand-blue">{entry.target_type}</span>
                </p>
                <p className="text-[11px] text-muted">
                  Target: {entry.target_id || '—'} · Details: {JSON.stringify(entry.details)}
                </p>
              </div>
              <span className="shrink-0 text-[11px] text-muted">
                {formatDateShort(entry.created_at)}
              </span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};

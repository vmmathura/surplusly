import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import type {
  AdminAuditLogRow,
  AdminDashboardOverview,
  AdminDonationModerationItem,
  AdminReportQueueItem,
  DonationRow,
  Profile,
  ReportTargetType,
  SafetyReportRow,
} from '@/types/database';

function requireSupabase() {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }
  return supabase;
}

export const REPORT_REASONS = [
  'Suspicious or Fake Listing',
  'Attempted Payment for Free Food',
  'Expired or Unsafe Food/Item',
  'Misleading Quantity or Condition',
  'Duplicate Spam Listing',
  'Fraudulent Organization or Behavior',
  'Other Safety Concern',
] as const;

export const ALLOWED_EVIDENCE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
];
export const MAX_EVIDENCE_SIZE_BYTES = 5 * 1024 * 1024;

export function validateReportEvidenceFile(file: File): string | null {
  if (!ALLOWED_EVIDENCE_TYPES.includes(file.type)) {
    return 'Unsupported evidence format. Upload JPG, PNG, WebP, or PDF only.';
  }
  if (file.size > MAX_EVIDENCE_SIZE_BYTES) {
    return 'Evidence file must be 5 MB or smaller.';
  }
  return null;
}

export const safetyReportSchema = z.object({
  reason: z.string().min(1, 'Please select a report reason.'),
  description: z
    .string()
    .trim()
    .min(10, 'Please enter at least 10 characters describing the issue.')
    .max(600, 'Description cannot exceed 600 characters.'),
});

export async function uploadReportEvidence(userId: string, file: File): Promise<string> {
  const err = validateReportEvidenceFile(file);
  if (err) throw new Error(err);

  const client = requireSupabase();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `${userId}/report-${Date.now()}-${safeName}`;

  const { error } = await client.storage
    .from('report-evidence')
    .upload(storagePath, file, { upsert: false, contentType: file.type });

  if (error) throw new Error(error.message);
  return storagePath;
}

export async function getSignedReportEvidenceUrl(
  storagePath: string,
  expiresInSec = 120,
): Promise<string> {
  const client = requireSupabase();
  const { data, error } = await client.storage
    .from('report-evidence')
    .createSignedUrl(storagePath, expiresInSec);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message || 'Unable to generate signed evidence URL.');
  }
  return data.signedUrl;
}

export async function submitSafetyReport(params: {
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  description: string;
  evidencePath?: string | null;
}): Promise<SafetyReportRow> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('submit_safety_report', {
    p_target_type: params.targetType,
    p_target_id: params.targetId,
    p_reason: params.reason,
    p_description: params.description,
    p_evidence_path: params.evidencePath ?? null,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Unable to submit safety report.');
  return data;
}

export async function fetchAdminDashboardOverview(
  days = 30,
): Promise<AdminDashboardOverview> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_admin_dashboard_overview', {
    p_days: days,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Unable to load admin overview.');
  return data;
}

export async function fetchAdminReportsQueue(): Promise<AdminReportQueueItem[]> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_admin_reports_queue');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function adminResolveReport(params: {
  reportId: string;
  status: 'investigating' | 'resolved' | 'dismissed';
  resolution?: string;
}): Promise<SafetyReportRow> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_resolve_report', {
    p_report_id: params.reportId,
    p_status: params.status,
    p_admin_resolution: params.resolution ?? null,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Unable to update report.');
  return data;
}

export async function adminSetUserRestriction(params: {
  userId: string;
  isSuspended: boolean;
  reason: string;
}): Promise<Profile> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_set_user_restriction', {
    p_user_id: params.userId,
    p_is_suspended: params.isSuspended,
    p_reason: params.reason,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Unable to update user status.');
  return data;
}

export async function fetchAdminDonationsForModeration(): Promise<
  AdminDonationModerationItem[]
> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_admin_moderation_donations');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function adminModerateDonation(params: {
  donationId: string;
  decision: 'approve' | 'flag_duplicate' | 'remove';
  reason: string;
}): Promise<DonationRow> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_moderate_donation', {
    p_donation_id: params.donationId,
    p_decision: params.decision,
    p_reason: params.reason,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Unable to moderate donation.');
  return data;
}

export async function fetchAdminAuditLogs(): Promise<AdminAuditLogRow[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('admin_audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) throw new Error(error.message);
  return data ?? [];
}

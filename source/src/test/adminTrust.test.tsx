import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { ReportModal } from '@/components/reports/ReportModal';
import { validateReportEvidenceFile } from '@/lib/adminService';
import { AdminPage } from '@/pages/app/AdminPage';
import type {
  AdminAuditLogRow,
  AdminDashboardOverview,
  AdminDonationModerationItem,
  AdminReportQueueItem,
  Profile,
} from '@/types/database';

const mockUseAuth = vi.fn();
const mockFetchAdminQueue = vi.fn();
const mockFetchAdminDashboardOverview = vi.fn();
const mockFetchAdminReportsQueue = vi.fn();
const mockAdminResolveReport = vi.fn();
const mockGetSignedReportEvidenceUrl = vi.fn();
const mockAdminSetUserRestriction = vi.fn();
const mockFetchAdminDonationsForModeration = vi.fn();
const mockAdminModerateDonation = vi.fn();
const mockFetchAdminAuditLogs = vi.fn();
const mockSubmitSafetyReport = vi.fn();
const mockUploadReportEvidence = vi.fn();
const mockProfilesLimit = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/lib/organizationService', () => ({
  fetchAdminOrganizationQueue: (...args: unknown[]) => mockFetchAdminQueue(...args),
  getSignedOrgDocumentUrl: vi.fn(),
  reviewOrganizationAsAdmin: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        order: () => ({
          limit: (...args: unknown[]) => mockProfilesLimit(...args),
        }),
      }),
    }),
  },
}));

vi.mock('@/lib/adminService', async () => {
  const actual = await vi.importActual<typeof import('@/lib/adminService')>(
    '@/lib/adminService',
  );
  return {
    ...actual,
    fetchAdminDashboardOverview: (...args: unknown[]) =>
      mockFetchAdminDashboardOverview(...args),
    fetchAdminReportsQueue: (...args: unknown[]) =>
      mockFetchAdminReportsQueue(...args),
    adminResolveReport: (...args: unknown[]) => mockAdminResolveReport(...args),
    getSignedReportEvidenceUrl: (...args: unknown[]) =>
      mockGetSignedReportEvidenceUrl(...args),
    adminSetUserRestriction: (...args: unknown[]) =>
      mockAdminSetUserRestriction(...args),
    fetchAdminDonationsForModeration: (...args: unknown[]) =>
      mockFetchAdminDonationsForModeration(...args),
    adminModerateDonation: (...args: unknown[]) =>
      mockAdminModerateDonation(...args),
    fetchAdminAuditLogs: (...args: unknown[]) => mockFetchAdminAuditLogs(...args),
    submitSafetyReport: (...args: unknown[]) => mockSubmitSafetyReport(...args),
    uploadReportEvidence: (...args: unknown[]) => mockUploadReportEvidence(...args),
  };
});

const nowIso = new Date().toISOString();

const sampleOverview: AdminDashboardOverview = {
  window_days: 30,
  generated_at: nowIso,
  metrics: {
    total_users: 42,
    donor_count: 25,
    receiver_count: 15,
    admin_count: 2,
    suspended_users: 1,
    pending_org_verifications: 3,
    approved_orgs: 11,
    active_donations: 18,
    completed_donations: 29,
    expired_donations: 4,
    cancelled_donations: 2,
    total_requests: 37,
    successful_collections: 26,
    non_food_paid_total: 4200,
    pending_escrow_total: 600,
    pending_withdrawals_count: 2,
    pending_withdrawals_amount: 1200,
    open_reports_count: 2,
    food_donations_count: 34,
    non_food_donations_count: 19,
  },
  activity_series: [
    { day: '2026-12-11', donations_created: 5, collections_verified: 3 },
    { day: '2026-12-12', donations_created: 7, collections_verified: 4 },
  ],
  category_breakdown: [
    { category: 'food', count: 24 },
    { category: 'books', count: 12 },
  ],
  geo_activity: [
    { city: 'Coimbatore', donations_count: 28, collections_count: 19 },
    { city: 'Madurai', donations_count: 11, collections_count: 7 },
  ],
};

const sampleReports: AdminReportQueueItem[] = [
  {
    id: 'rpt-1',
    reporter_alias: 'Reporter #A1B2C3',
    target_type: 'donation',
    target_id: 'don-9',
    target_label: 'Packed Meals',
    reason: 'Attempted Payment for Free Food',
    description: 'Listing notes ask receivers for cash at pickup.',
    evidence_path: 'rec-1/report-proof.png',
    status: 'open',
    admin_resolution: null,
    resolved_at: null,
    created_at: nowIso,
  },
];

const sampleModDonations: AdminDonationModerationItem[] = [
  {
    id: 'don-9',
    title: 'Packed Meals',
    category: 'food',
    pricing_type: 'free',
    price_amount: 0,
    quantity_total: 40,
    quantity_remaining: 40,
    quantity_unit: 'Packets',
    pickup_city: 'Coimbatore',
    status: 'active',
    is_duplicate_flagged: true,
    donor_id: 'donor-1',
    donor_name: 'Aishwarya S.D',
    expires_at: nowIso,
    created_at: nowIso,
  },
];

const sampleProfiles: Profile[] = [
  {
    id: 'donor-1',
    full_name: 'Aishwarya S.D',
    email: 'aishwarya@example.com',
    phone: '+919876543210',
    phone_verified: true,
    role: 'donor',
    avatar_url: null,
    bio: '',
    default_city: 'Coimbatore',
    default_lat: null,
    default_lng: null,
    discovery_radius_km: 15,
    notification_preferences: {
      nearby_matches: true,
      request_updates: true,
      expiry_alerts: true,
      wallet_updates: true,
      email_digest: false,
    },
    trust_score: 85,
    is_suspended: false,
    created_at: nowIso,
    updated_at: nowIso,
  },
];

const sampleAuditLogs: AdminAuditLogRow[] = [
  {
    id: 'aud-1',
    admin_id: 'admin-1',
    action: 'organization_approved',
    target_type: 'organization',
    target_id: 'org-1',
    details: { organization_name: 'Shelter Home' },
    created_at: nowIso,
  },
];

describe('Stage 11 — Admin Analytics, Trust & Safety, and Security', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchAdminQueue.mockResolvedValue([]);
    mockProfilesLimit.mockResolvedValue({ data: sampleProfiles, error: null });
  });

  it('validates safety report evidence files and submits private report via RPC', async () => {
    const badFile = new File(['abc'], 'script.exe', { type: 'application/x-msdownload' });
    expect(validateReportEvidenceFile(badFile)).toMatch(/unsupported evidence format/i);

    const validFile = new File(['pngdata'], 'evidence.png', { type: 'image/png' });
    expect(validateReportEvidenceFile(validFile)).toBeNull();

    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: { id: 'rec-1', role: 'receiver' },
    });
    mockUploadReportEvidence.mockResolvedValue('rec-1/report-evidence.png');
    mockSubmitSafetyReport.mockResolvedValue({
      id: 'rpt-99',
      status: 'open',
    });

    render(
      <ReportModal
        isOpen
        onClose={vi.fn()}
        targetType="donation"
        targetId="don-9"
        targetTitle="Packed Meals"
      />,
    );

    // Rejects short description
    fireEvent.change(screen.getByLabelText(/details/i), {
      target: { value: 'Too short' },
    });
    fireEvent.click(screen.getByRole('button', { name: /submit report/i }));
    expect(
      await screen.findByText(/at least 10 characters/i),
    ).toBeInTheDocument();
    expect(mockSubmitSafetyReport).not.toHaveBeenCalled();

    // Valid submission with private evidence
    fireEvent.change(screen.getByLabelText(/details/i), {
      target: { value: 'Donor asked for money on a free food listing at pickup.' },
    });
    const fileInput = screen.getByLabelText(/private evidence/i);
    fireEvent.change(fileInput, { target: { files: [validFile] } });
    fireEvent.click(screen.getByRole('button', { name: /submit report/i }));

    await waitFor(() => {
      expect(mockUploadReportEvidence).toHaveBeenCalledWith('rec-1', validFile);
      expect(mockSubmitSafetyReport).toHaveBeenCalledWith(
        expect.objectContaining({
          targetType: 'donation',
          targetId: 'don-9',
          evidencePath: 'rec-1/report-evidence.png',
        }),
      );
    });
    expect(
      await screen.findByText(/safety report submitted to platform admins/i),
    ).toBeInTheDocument();
  });

  it('loads real database-driven Overview & Analytics with date range switching', async () => {
    mockFetchAdminDashboardOverview
      .mockResolvedValueOnce(sampleOverview)
      .mockResolvedValueOnce({ ...sampleOverview, window_days: 7 });

    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );

    fireEvent.click(
      await screen.findByRole('button', { name: /overview & analytics/i }),
    );

    expect(
      await screen.findByText('Platform Metrics & Analytics'),
    ).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('Coimbatore')).toBeInTheDocument();
    expect(screen.getByText('Zero PII')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Last 7 Days' }));
    await waitFor(() => {
      expect(mockFetchAdminDashboardOverview).toHaveBeenCalledWith(7);
    });
  });

  it('supports Admin safety reports review with private signed evidence URLs and mandatory resolution notes', async () => {
    mockFetchAdminReportsQueue.mockResolvedValue(sampleReports);
    mockGetSignedReportEvidenceUrl.mockResolvedValue(
      'https://example.supabase.co/signed-evidence',
    );
    mockAdminResolveReport.mockResolvedValue({
      ...sampleReports[0],
      status: 'resolved',
      admin_resolution: 'Listing removed and donor warned.',
    });

    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );

    fireEvent.click(
      await screen.findByRole('button', { name: /safety reports/i }),
    );

    expect(await screen.findByText('Reporter #A1B2C3')).toBeInTheDocument();
    expect(
      screen.getByText('Attempted Payment for Free Food'),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /view private evidence/i }),
    );
    await waitFor(() => {
      expect(mockGetSignedReportEvidenceUrl).toHaveBeenCalledWith(
        'rec-1/report-proof.png',
        120,
      );
    });
    openSpy.mockRestore();

    fireEvent.click(screen.getByRole('button', { name: /review report/i }));
    fireEvent.change(screen.getByLabelText(/admin resolution notes/i), {
      target: { value: 'Listing removed and donor warned.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /resolve report/i }));

    await waitFor(() => {
      expect(mockAdminResolveReport).toHaveBeenCalledWith({
        reportId: 'rpt-1',
        status: 'resolved',
        resolution: 'Listing removed and donor warned.',
      });
    });
  });

  it('supports Admin donation moderation, user restriction, and immutable audit trail', async () => {
    mockFetchAdminDonationsForModeration.mockResolvedValue(sampleModDonations);
    mockAdminModerateDonation.mockResolvedValue({
      id: 'don-9',
      title: 'Packed Meals',
      status: 'removed',
    });
    mockAdminSetUserRestriction.mockResolvedValue({
      ...sampleProfiles[0],
      is_suspended: true,
    });
    mockFetchAdminAuditLogs.mockResolvedValue(sampleAuditLogs);

    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );

    // 1. Moderate duplicate-flagged donation
    fireEvent.click(await screen.findByRole('button', { name: 'Donations' }));
    expect(await screen.findByText('Duplicate Flagged')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Moderate' }));
    fireEvent.change(screen.getByLabelText(/moderation reason/i), {
      target: { value: 'Duplicate listing confirmed' },
    });
    fireEvent.click(screen.getByRole('button', { name: /remove listing/i }));

    await waitFor(() => {
      expect(mockAdminModerateDonation).toHaveBeenCalledWith({
        donationId: 'don-9',
        decision: 'remove',
        reason: 'Duplicate listing confirmed',
      });
    });

    // 2. Restrict user account
    fireEvent.click(screen.getByRole('button', { name: /users \(1\)/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Restrict' }));
    fireEvent.change(screen.getByLabelText(/administrative restriction reason/i), {
      target: { value: 'Repeated policy violation' },
    });
    fireEvent.click(screen.getByRole('button', { name: /confirm suspension/i }));

    await waitFor(() => {
      expect(mockAdminSetUserRestriction).toHaveBeenCalledWith({
        userId: 'donor-1',
        isSuspended: true,
        reason: 'Repeated policy violation',
      });
    });

    // 3. View Admin Action History
    fireEvent.click(screen.getByRole('button', { name: /action history/i }));
    expect(
      await screen.findByText(/Admin Action History \(Immutable Audit Log\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/organization_approved/i)).toBeInTheDocument();
  });

  it('prevents non-admin accounts from accessing Admin routes', () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'donor-1' },
      profile: { id: 'donor-1', role: 'donor' },
      loading: false,
      initialized: true,
    });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route path="/admin" element={<AdminPage />} />
          </Route>
          <Route path="/dashboard" element={<div>Blocked Non-Admin</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Blocked Non-Admin')).toBeInTheDocument();
  });
});

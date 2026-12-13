import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { VerificationGateNotice } from '@/components/organization/VerificationGateNotice';
import { AdminPage } from '@/pages/app/AdminPage';
import { OrganizationStatusPage } from '@/pages/app/OrganizationStatusPage';
import { OrganizationVerificationPage } from '@/pages/app/OrganizationVerificationPage';
import {
  getOrgStatusPresentation,
  organizationSubmitSchema,
  validateOrgDocumentFile,
} from '@/lib/validation/organizationSchemas';
import type { OrganizationRow, OrganizationSummary } from '@/types/database';

const mockUseAuth = vi.fn();
const mockFetchMyOrg = vi.fn();
const mockSaveOrgDetails = vi.fn();
const mockUploadOrgDoc = vi.fn();
const mockFetchAdminQueue = vi.fn();
const mockReviewOrgAsAdmin = vi.fn();
const mockGetSignedUrl = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/lib/organizationService', () => ({
  fetchMyOrganizationWithDocs: (...args: unknown[]) => mockFetchMyOrg(...args),
  saveOrganizationDetails: (...args: unknown[]) => mockSaveOrgDetails(...args),
  uploadOrganizationDocument: (...args: unknown[]) => mockUploadOrgDoc(...args),
  uploadOrganizationLogo: vi.fn(),
  getSignedOrgDocumentUrl: (...args: unknown[]) => mockGetSignedUrl(...args),
  fetchAdminOrganizationQueue: (...args: unknown[]) => mockFetchAdminQueue(...args),
  reviewOrganizationAsAdmin: (...args: unknown[]) => mockReviewOrgAsAdmin(...args),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        order: () => ({
          limit: () => Promise.resolve({ data: [], error: null }),
        }),
      }),
    }),
  },
}));

function makeOrg(overrides: Partial<OrganizationRow> = {}): OrganizationRow {
  return {
    id: 'org-1',
    owner_id: 'rec-1',
    name: 'Shelter Home for Elderly & Children',
    org_type: 'Shelter Home',
    registration_number: 'TN/2025/04789',
    year_established: 2015,
    about: 'Providing daily meals and care.',
    authorized_person: 'Revathi S',
    official_email: 'shelter@example.org',
    phone: '+91 98765 43210',
    address: '123 Welfare Street, Coimbatore',
    pincode: '641001',
    latitude: 11.0168,
    longitude: 76.9558,
    logo_url: null,
    verification_status: 'pending',
    rejection_reason: null,
    submitted_at: '2026-12-12T10:00:00Z',
    reviewed_at: null,
    verified_by: null,
    verified_at: null,
    created_at: '2026-12-12T09:00:00Z',
    updated_at: '2026-12-12T10:00:00Z',
    ...overrides,
  };
}

describe('Stage 5: Organization Validation & File Rules', () => {
  it('validates complete organization registration including geolocation coordinates', () => {
    const valid = organizationSubmitSchema.safeParse({
      name: 'Shelter Home for Elderly & Children',
      org_type: 'Shelter Home',
      registration_number: 'TN/2025/04789',
      year_established: 2015,
      about: 'Care home',
      authorized_person: 'Revathi S',
      official_email: 'shelter@example.org',
      phone: '+91 98765 43210',
      address: '123 Welfare Street, Coimbatore',
      pincode: '641001',
      latitude: 11.0168,
      longitude: 76.9558,
    });
    expect(valid.success).toBe(true);

    const invalidCoords = organizationSubmitSchema.safeParse({
      name: 'Shelter Home',
      org_type: 'Shelter Home',
      registration_number: 'TN/2025/04789',
      authorized_person: 'Revathi S',
      official_email: 'bad-email',
      phone: '12',
      address: '123 St',
      pincode: '641001',
      latitude: 120,
      longitude: 76.9558,
    });
    expect(invalidCoords.success).toBe(false);
  });

  it('enforces MIME types and max file sizes for KYC documents and logos', () => {
    const validPdf = new File(['%PDF'], 'reg.pdf', { type: 'application/pdf' });
    expect(validateOrgDocumentFile(validPdf, 'kyc')).toBeNull();

    const wrongType = new File(['exe'], 'script.exe', { type: 'application/x-msdownload' });
    expect(validateOrgDocumentFile(wrongType, 'kyc')).toMatch(/PDF, JPG, or PNG/);

    const oversizedDoc = new File([new Uint8Array(5 * 1024 * 1024 + 10)], 'big.pdf', {
      type: 'application/pdf',
    });
    expect(validateOrgDocumentFile(oversizedDoc, 'kyc')).toMatch(/5 MB/);

    const oversizedLogo = new File([new Uint8Array(2 * 1024 * 1024 + 10)], 'logo.png', {
      type: 'image/png',
    });
    expect(validateOrgDocumentFile(oversizedLogo, 'logo')).toMatch(/2 MB/);
  });

  it('maps verification statuses cleanly including Pending, Under Review, Verified, and Rejected', () => {
    expect(getOrgStatusPresentation('pending').label).toBe('Pending');
    expect(getOrgStatusPresentation('under_review').label).toBe('Under Review');
    expect(getOrgStatusPresentation('approved').label).toBe('Verified');
    expect(getOrgStatusPresentation('rejected').label).toBe('Rejected');
  });
});

describe('Stage 5: Verification Gate, Registration & Resubmission', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('restricts unverified receiver routes with helpful explanation until approved', () => {
    const underReviewOrg: OrganizationSummary = {
      id: 'org-1',
      owner_id: 'rec-1',
      name: 'Shelter Home',
      org_type: 'Shelter Home',
      registration_number: 'TN/2025/04789',
      verification_status: 'under_review',
      rejection_reason: null,
      submitted_at: '2026-12-12T10:00:00Z',
      reviewed_at: null,
      verified_at: null,
      updated_at: '2026-12-12T10:00:00Z',
    };

    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: { id: 'rec-1', role: 'receiver', is_suspended: false },
      organization: underReviewOrg,
      loading: false,
      profileError: null,
      signOut: vi.fn(),
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/claim']}>
        <Routes>
          <Route path="/dashboard" element={<div>Redirected to Dashboard Gate</div>} />
          <Route element={<ProtectedRoute allowedRoles={['receiver']} requireVerifiedOrg />}>
            <Route path="/claim" element={<div>Claim Page</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Redirected to Dashboard Gate')).toBeInTheDocument();
    expect(screen.queryByText('Claim Page')).not.toBeInTheDocument();
    unmount();

    render(
      <MemoryRouter>
        <VerificationGateNotice organization={underReviewOrg} />
      </MemoryRouter>
    );
    expect(screen.getByText('Under Review')).toBeInTheDocument();
    expect(screen.getByText(/Restricted actions locked until Verified/i)).toBeInTheDocument();
  });

  it('requires both mandatory documents before submitting and never auto-verifies on upload', async () => {
    const draftOrg = makeOrg({ verification_status: 'draft', submitted_at: null });
    mockFetchMyOrg.mockResolvedValue({ organization: draftOrg, documents: [] });
    mockUploadOrgDoc.mockResolvedValue({
      id: 'doc-1',
      organization_id: 'org-1',
      doc_type: 'gov_registration',
      storage_path: 'rec-1/org-1/gov_registration-1.pdf',
      file_name: 'cert.pdf',
      mime_type: 'application/pdf',
      size_bytes: 1024,
      uploaded_at: '2026-12-12T10:00:00Z',
    });

    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: {
        id: 'rec-1',
        full_name: 'Revathi S',
        email: 'shelter@example.org',
        phone: '+91 98765 43210',
        role: 'receiver',
      },
      refreshProfile: vi.fn(),
    });

    render(
      <MemoryRouter>
        <OrganizationVerificationPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Organization Verification')).toBeInTheDocument();
    });

    // Submitting without required documents is blocked with clear message
    fireEvent.click(screen.getByRole('button', { name: /Submit for Verification/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Upload both Government Registration Certificate and Organization ID/i)
      ).toBeInTheDocument();
    });

    // Upload 1st document -> status stays Draft (never auto-verified!)
    const fileInput = document.querySelectorAll('input[type="file"]')[0] as HTMLInputElement;
    const pdfFile = new File(['%PDF'], 'cert.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    await waitFor(() => {
      expect(screen.getByText('cert.pdf')).toBeInTheDocument();
    });
    expect(screen.getByText('Draft')).toBeInTheDocument();
    expect(screen.queryByText('Verified')).not.toBeInTheDocument();
  });

  it('allows rejected organization to edit and resubmit for manual Admin verification', async () => {
    const rejectedOrg = makeOrg({
      verification_status: 'rejected',
      rejection_reason: 'Registration certificate scan was blurry.',
    });

    mockFetchMyOrg.mockResolvedValue({
      organization: rejectedOrg,
      documents: [
        {
          id: 'd1',
          organization_id: 'org-1',
          doc_type: 'gov_registration',
          storage_path: 'rec-1/org-1/gov.pdf',
          file_name: 'gov.pdf',
          mime_type: 'application/pdf',
          size_bytes: 2048,
          uploaded_at: '2026-12-12T09:30:00Z',
        },
        {
          id: 'd2',
          organization_id: 'org-1',
          doc_type: 'authorization_proof',
          storage_path: 'rec-1/org-1/auth.pdf',
          file_name: 'auth.pdf',
          mime_type: 'application/pdf',
          size_bytes: 2048,
          uploaded_at: '2026-12-12T09:31:00Z',
        },
      ],
    });
    mockSaveOrgDetails.mockResolvedValue(
      makeOrg({ verification_status: 'pending', rejection_reason: null })
    );

    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: { id: 'rec-1', role: 'receiver' },
      refreshProfile: vi.fn(),
    });

    render(
      <MemoryRouter>
        <OrganizationVerificationPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Registration certificate scan was blurry/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Resubmit for Verification/i }));

    await waitFor(() => {
      expect(mockSaveOrgDetails).toHaveBeenCalledWith(
        expect.objectContaining({
          existingOrgId: 'org-1',
          intent: 'pending',
        })
      );
    });
    expect(
      screen.getByText(/Submitted for manual Admin verification/i)
    ).toBeInTheDocument();
  });

  it('renders dedicated OrganizationStatusPage timeline with private document preview', async () => {
    mockFetchMyOrg.mockResolvedValue({
      organization: makeOrg({ verification_status: 'under_review' }),
      documents: [
        {
          id: 'd1',
          organization_id: 'org-1',
          doc_type: 'gov_registration',
          storage_path: 'rec-1/org-1/gov.pdf',
          file_name: 'gov.pdf',
          mime_type: 'application/pdf',
          size_bytes: 4096,
          uploaded_at: '2026-12-12T09:30:00Z',
        },
        {
          id: 'd2',
          organization_id: 'org-1',
          doc_type: 'authorization_proof',
          storage_path: 'rec-1/org-1/auth.pdf',
          file_name: 'auth.pdf',
          mime_type: 'application/pdf',
          size_bytes: 2048,
          uploaded_at: '2026-12-12T09:31:00Z',
        },
      ],
    });

    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: { id: 'rec-1', role: 'receiver' },
    });

    render(
      <MemoryRouter>
        <OrganizationStatusPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Verification Timeline')).toBeInTheDocument();
    });
    expect(screen.getByText('gov.pdf')).toBeInTheDocument();
    expect(screen.getAllByText('Locked until Verified')).toHaveLength(2);
  });
});

describe('Stage 5: Admin Review Queue & Permissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows Admin to review private docs, reject with mandatory reason, and approve', async () => {
    mockFetchAdminQueue.mockResolvedValue([
      {
        ...makeOrg({ verification_status: 'pending' }),
        documents: [
          {
            id: 'd1',
            organization_id: 'org-1',
            doc_type: 'gov_registration',
            storage_path: 'rec-1/org-1/gov.pdf',
            file_name: 'gov.pdf',
            mime_type: 'application/pdf',
            size_bytes: 2048,
            uploaded_at: '2026-12-12T09:30:00Z',
          },
        ],
      },
    ]);
    mockReviewOrgAsAdmin.mockResolvedValue(
      makeOrg({ verification_status: 'rejected', rejection_reason: 'Missing seal on ID' })
    );

    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Shelter Home for Elderly & Children')).toBeInTheDocument();
    });

    // Preview private document via short-lived signed URL before decision
    mockGetSignedUrl.mockResolvedValue('https://example.supabase.co/signed-url');
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    fireEvent.click(screen.getByRole('button', { name: /gov registration: gov\.pdf/i }));
    await waitFor(() => {
      expect(mockGetSignedUrl).toHaveBeenCalledWith('rec-1/org-1/gov.pdf', 120);
    });
    openSpy.mockRestore();

    // Reject requires a non-empty reason
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    const confirmRejectBtn = screen.getByRole('button', { name: 'Confirm Rejection' });
    expect(confirmRejectBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Mandatory Rejection Reason *'), {
      target: { value: 'Missing seal on ID' },
    });
    expect(confirmRejectBtn).not.toBeDisabled();
    fireEvent.click(confirmRejectBtn);

    await waitFor(() => {
      expect(mockReviewOrgAsAdmin).toHaveBeenCalledWith({
        orgId: 'org-1',
        decision: 'rejected',
        reason: 'Missing seal on ID',
      });
    });

    // Switch to Rejected tab and Approve
    fireEvent.click(screen.getByRole('button', { name: 'Rejected' }));
    mockReviewOrgAsAdmin.mockResolvedValueOnce(makeOrg({ verification_status: 'approved' }));
    fireEvent.click(screen.getByRole('button', { name: /Approve \(Verify\)/i }));
    await waitFor(() => {
      expect(mockReviewOrgAsAdmin).toHaveBeenCalledWith({
        orgId: 'org-1',
        decision: 'approved',
        reason: undefined,
      });
    });
  });

  it('blocks non-admin users from accessing Admin verification review route', () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: { id: 'rec-1', role: 'receiver', is_suspended: false },
      organization: null,
      loading: false,
      profileError: null,
      signOut: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/dashboard" element={<div>Receiver Dashboard</div>} />
          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route path="/admin" element={<AdminPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Receiver Dashboard')).toBeInTheDocument();
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { IncomingRequestsPage } from '@/pages/app/IncomingRequestsPage';
import { MyRequestsPage } from '@/pages/app/MyRequestsPage';
import { QrScannerPage } from '@/pages/app/QrScannerPage';
import { CollectionHistoryPage } from '@/pages/app/CollectionHistoryPage';
import type {
  CollectionHistoryItem,
  CollectionRow,
  DonorIncomingRequestItem,
  OrganizationSummary,
  PickupQrPass,
  ReceiverMyRequestItem,
} from '@/types/database';

const mockUseAuth = vi.fn();
const mockFetchIncoming = vi.fn();
const mockRespondRequest = vi.fn();
const mockFetchMyRequests = vi.fn();
const mockCancelMyRequest = vi.fn();
const mockMarkPickupReadyAndIssueQr = vi.fn();
const mockVerifyCollectionQr = vi.fn();
const mockFetchCollectionHistory = vi.fn();
const mockQrToDataUrl = vi.fn();
const mockHtml5QrcodeStart = vi.fn();
const mockHtml5QrcodeStop = vi.fn();
const mockHtml5QrcodeClear = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/lib/requestService', () => ({
  fetchDonorIncomingRequests: (...args: unknown[]) => mockFetchIncoming(...args),
  respondToDonationRequest: (...args: unknown[]) => mockRespondRequest(...args),
  fetchReceiverMyRequests: (...args: unknown[]) => mockFetchMyRequests(...args),
  cancelMyDonationRequest: (...args: unknown[]) => mockCancelMyRequest(...args),
}));

vi.mock('@/lib/collectionService', () => ({
  markPickupReadyAndIssueQr: (...args: unknown[]) => mockMarkPickupReadyAndIssueQr(...args),
  verifyCollectionQr: (...args: unknown[]) => mockVerifyCollectionQr(...args),
  fetchCollectionHistory: (...args: unknown[]) => mockFetchCollectionHistory(...args),
}));

vi.mock('qrcode', () => ({
  default: {
    toDataURL: (...args: unknown[]) => mockQrToDataUrl(...args),
  },
}));

vi.mock('html5-qrcode', () => ({
  Html5Qrcode: class MockHtml5Qrcode {
    start(...args: unknown[]) {
      return mockHtml5QrcodeStart(...args);
    }
    stop(...args: unknown[]) {
      return mockHtml5QrcodeStop(...args);
    }
    clear(...args: unknown[]) {
      return mockHtml5QrcodeClear(...args);
    }
  },
}));

const futureIso = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
const nowIso = new Date().toISOString();

const approvedOrg: OrganizationSummary = {
  id: 'org-1',
  owner_id: 'rec-1',
  name: 'Shelter Home for Elderly & Children',
  org_type: 'Shelter Home',
  registration_number: 'TN/2025/04789',
  verification_status: 'approved',
  rejection_reason: null,
  submitted_at: nowIso,
  reviewed_at: nowIso,
  verified_at: nowIso,
  updated_at: nowIso,
};

function makeIncomingItem(
  overrides: Partial<DonorIncomingRequestItem> = {},
): DonorIncomingRequestItem {
  return {
    id: 'req-1',
    donation_id: 'don-1',
    donation_title: 'Fresh Meals - 50 Packets',
    donation_category: 'food',
    quantity_unit: 'Packets',
    donation_quantity_remaining: 30,
    donation_status: 'active',
    requester_id: 'rec-1',
    organization_id: 'org-1',
    organization_name: 'Shelter Home for Elderly & Children',
    organization_type: 'Shelter Home',
    organization_verification_status: 'approved',
    requested_quantity: 20,
    beneficiary_count: 20,
    purpose: 'Evening meal service for shelter residents.',
    preferred_pickup_time: '6:30 PM Today',
    note: 'Volunteer arriving at 6:30 PM.',
    status: 'accepted',
    rejection_reason: null,
    accepted_at: nowIso,
    ready_for_pickup_at: null,
    responded_at: nowIso,
    collected_at: null,
    created_at: nowIso,
    ...overrides,
  };
}

function makeMyRequestItem(
  overrides: Partial<ReceiverMyRequestItem> = {},
): ReceiverMyRequestItem {
  return {
    id: 'req-1',
    donation_id: 'don-1',
    donation_title: 'Fresh Meals - 50 Packets',
    donation_category: 'food',
    quantity_unit: 'Packets',
    pickup_city: 'Coimbatore',
    pickup_timings: '6:00 PM - 8:30 PM',
    expires_at: futureIso,
    pickup_address: '12 Race Course Road, Coimbatore 641018',
    contact_name: 'Aishwarya S.D',
    contact_phone: '+91 98765 43210',
    collection_instructions: 'Ring bell at main kitchen gate.',
    requested_quantity: 20,
    beneficiary_count: 20,
    purpose: 'Evening meal service',
    preferred_pickup_time: '6:30 PM Today',
    note: null,
    status: 'ready_for_pickup',
    rejection_reason: null,
    accepted_at: nowIso,
    ready_for_pickup_at: nowIso,
    responded_at: nowIso,
    collected_at: null,
    created_at: nowIso,
    ...overrides,
  };
}

const sampleQrPass: PickupQrPass = {
  request_id: 'req-1',
  qr_token: 'SLYQR-0123456789abcdef',
  backup_code: 'SLY-A1B2C3',
  expires_at: futureIso,
  ready_for_pickup_at: nowIso,
};

const sampleCollection: CollectionRow = {
  id: 'col-1',
  request_id: 'req-1',
  donation_id: 'don-1',
  donor_id: 'donor-1',
  receiver_id: 'rec-1',
  organization_id: 'org-1',
  qr_token_id: 'qr-1',
  collected_quantity: 20,
  verified_by: 'rec-1',
  verified_at: nowIso,
  status: 'verified',
  created_at: nowIso,
};

const sampleHistory: CollectionHistoryItem[] = [
  {
    id: 'col-1',
    request_id: 'req-1',
    donation_id: 'don-1',
    donation_title: 'Fresh Meals - 50 Packets',
    donation_category: 'food',
    quantity_unit: 'Packets',
    pickup_city: 'Coimbatore',
    donor_id: 'donor-1',
    donor_name: 'Aishwarya S.D',
    receiver_id: 'rec-1',
    organization_id: 'org-1',
    organization_name: 'Shelter Home for Elderly & Children',
    collected_quantity: 20,
    verified_at: nowIso,
    status: 'verified',
  },
  {
    id: 'col-2',
    request_id: 'req-2',
    donation_id: 'don-2',
    donation_title: 'School Notebooks Bundle',
    donation_category: 'books',
    quantity_unit: 'Bundles',
    pickup_city: 'Madurai',
    donor_id: 'donor-1',
    donor_name: 'Aishwarya S.D',
    receiver_id: 'rec-1',
    organization_id: 'org-1',
    organization_name: 'Vidya Learning Trust',
    collected_quantity: 5,
    verified_at: nowIso,
    status: 'verified',
  },
];

describe('Stage 8 — Pickup & QR Collection Verification', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockQrToDataUrl.mockResolvedValue('data:image/png;base64,MOCKQR');
    mockHtml5QrcodeStop.mockResolvedValue(undefined);
  });

  it('allows donor to mark an accepted request ready for pickup and displays single-use QR pass', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'donor-1' },
      profile: { id: 'donor-1', role: 'donor', full_name: 'Aishwarya S.D' },
      organization: null,
      loading: false,
      initialized: true,
    });
    mockFetchIncoming
      .mockResolvedValueOnce([makeIncomingItem({ status: 'accepted' })])
      .mockResolvedValueOnce([
        makeIncomingItem({ status: 'ready_for_pickup', ready_for_pickup_at: nowIso }),
      ]);
    mockMarkPickupReadyAndIssueQr.mockResolvedValue(sampleQrPass);

    render(
      <MemoryRouter>
        <IncomingRequestsPage />
      </MemoryRouter>,
    );

    const markReadyBtn = await screen.findByRole('button', {
      name: /mark ready for pickup & issue qr/i,
    });
    fireEvent.click(markReadyBtn);

    await waitFor(() => {
      expect(mockMarkPickupReadyAndIssueQr).toHaveBeenCalledWith('req-1');
    });

    expect(await screen.findByText('Pickup Handover QR Pass')).toBeInTheDocument();
    expect(screen.getByText('SLY-A1B2C3')).toBeInTheDocument();
    expect(
      screen.getByAltText('Single-use pickup verification QR code'),
    ).toBeInTheDocument();
  });

  it('shows ready-for-pickup instructions and Scan Pickup QR action on receiver MyRequestsPage', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: { id: 'rec-1', role: 'receiver', full_name: 'Revathi S' },
      organization: approvedOrg,
      loading: false,
      initialized: true,
    });
    mockFetchMyRequests.mockResolvedValue([makeMyRequestItem()]);

    render(
      <MemoryRouter>
        <MyRequestsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Ready for Pickup')).toBeInTheDocument();
    expect(
      screen.getByText(/12 Race Course Road, Coimbatore 641018/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Ring bell at main kitchen gate\./i),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /scan pickup qr/i })).toHaveAttribute(
      'href',
      '/pickup/scan',
    );
  });

  it('blocks unverified receivers from opening QrScannerPage verification controls', () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: { id: 'rec-1', role: 'receiver', full_name: 'Revathi S' },
      organization: { ...approvedOrg, verification_status: 'pending' },
      loading: false,
      initialized: true,
    });

    render(
      <MemoryRouter>
        <QrScannerPage />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('button', { name: /start camera scan/i })).not.toBeInTheDocument();
    expect(
      screen.getByText(/Verified organization approval is required before verifying pickup collections/i),
    ).toBeInTheDocument();
  });

  it('handles camera permission denial gracefully and verifies manually entered backup code', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: { id: 'rec-1', role: 'receiver', full_name: 'Revathi S' },
      organization: approvedOrg,
      loading: false,
      initialized: true,
    });
    mockHtml5QrcodeStart.mockRejectedValue(new Error('NotAllowedError: Permission denied'));
    mockVerifyCollectionQr.mockResolvedValue(sampleCollection);

    render(
      <MemoryRouter>
        <QrScannerPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /start camera scan/i }));
    expect(
      await screen.findByText(/camera permission was denied\. allow camera access/i),
    ).toBeInTheDocument();

    const codeInput = screen.getByLabelText(/pickup verification code or qr token/i);
    fireEvent.change(codeInput, { target: { value: 'SLY-A1B2C3' } });
    fireEvent.click(
      screen.getByRole('button', { name: /verify pickup & complete collection/i }),
    );

    await waitFor(() => {
      expect(mockVerifyCollectionQr).toHaveBeenCalledWith('SLY-A1B2C3');
    });
    expect(
      await screen.findByText(/collection verified & recorded/i),
    ).toBeInTheDocument();
  });

  it.each([
    ['Invalid pickup QR or backup code.', /invalid token:/i],
    ['This pickup QR token has expired.', /token expired:/i],
    ['This pickup QR token has already been used.', /already used:/i],
    ['This pickup QR token has been revoked or superseded.', /token revoked:/i],
    ['Forbidden: pickup belongs to a different receiver organization.', /unauthorized:/i],
  ])(
    'displays clear feedback for server error "%s"',
    async (serverError, expectedText) => {
      mockUseAuth.mockReturnValue({
        user: { id: 'rec-1' },
        profile: { id: 'rec-1', role: 'receiver', full_name: 'Revathi S' },
        organization: approvedOrg,
        loading: false,
        initialized: true,
      });
      mockVerifyCollectionQr.mockRejectedValueOnce(new Error(serverError));

      render(
        <MemoryRouter>
          <QrScannerPage />
        </MemoryRouter>,
      );

      fireEvent.change(
        screen.getByLabelText(/pickup verification code or qr token/i),
        { target: { value: 'SLY-TEST01' } },
      );
      fireEvent.click(
        screen.getByRole('button', { name: /verify pickup & complete collection/i }),
      );

      expect(await screen.findByRole('alert')).toHaveTextContent(expectedText);
    },
  );

  it('prevents concurrent duplicate verification submissions while RPC is in flight', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: { id: 'rec-1', role: 'receiver', full_name: 'Revathi S' },
      organization: approvedOrg,
      loading: false,
      initialized: true,
    });

    let resolveVerify!: (val: CollectionRow) => void;
    mockVerifyCollectionQr.mockImplementation(
      () =>
        new Promise<CollectionRow>((resolve) => {
          resolveVerify = resolve;
        }),
    );

    render(
      <MemoryRouter>
        <QrScannerPage />
      </MemoryRouter>,
    );

    fireEvent.change(
      screen.getByLabelText(/pickup verification code or qr token/i),
      { target: { value: 'SLY-A1B2C3' } },
    );

    const submitBtn = screen.getByRole('button', {
      name: /verify pickup & complete collection/i,
    });
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);

    expect(mockVerifyCollectionQr).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('button', { name: /verifying on supabase/i }),
    ).toBeDisabled();

    resolveVerify(sampleCollection);
    expect(
      await screen.findByText(/collection verified & recorded/i),
    ).toBeInTheDocument();
  });

  it('renders CollectionHistoryPage with search, category filter, empty state, and error handling', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'donor-1' },
      profile: { id: 'donor-1', role: 'donor', full_name: 'Aishwarya S.D' },
      organization: null,
      loading: false,
      initialized: true,
    });
    mockFetchCollectionHistory.mockResolvedValueOnce(sampleHistory);

    render(
      <MemoryRouter>
        <CollectionHistoryPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Fresh Meals - 50 Packets')).toBeInTheDocument();
    expect(screen.getByText('School Notebooks Bundle')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search collection history'), {
      target: { value: 'Madurai' },
    });
    expect(screen.queryByText('Fresh Meals - 50 Packets')).not.toBeInTheDocument();
    expect(screen.getByText('School Notebooks Bundle')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter collection category'), {
      target: { value: 'electronics' },
    });
    expect(
      screen.getByText('No collection records match your filters'),
    ).toBeInTheDocument();

    mockFetchCollectionHistory.mockRejectedValueOnce(new Error('Network down'));
    render(
      <MemoryRouter>
        <CollectionHistoryPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Network down')).toBeInTheDocument();
  });

  it('blocks donor accounts from accessing receiver-only /pickup/scan route', () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'donor-1' },
      profile: { id: 'donor-1', role: 'donor', full_name: 'Aishwarya S.D' },
      organization: null,
      loading: false,
      initialized: true,
    });

    render(
      <MemoryRouter initialEntries={['/pickup/scan']}>
        <Routes>
          <Route element={<ProtectedRoute allowedRoles={['receiver']} />}>
            <Route path="/pickup/scan" element={<QrScannerPage />} />
          </Route>
          <Route path="/dashboard" element={<div>Donor Dashboard Redirect</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Donor Dashboard Redirect')).toBeInTheDocument();
    expect(screen.queryByText(/Manual Verification Code Fallback/i)).not.toBeInTheDocument();
  });
});

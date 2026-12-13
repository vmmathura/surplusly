import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { DonationDetailPage } from '@/pages/app/DonationDetailPage';
import { IncomingRequestsPage } from '@/pages/app/IncomingRequestsPage';
import { MyRequestsPage } from '@/pages/app/MyRequestsPage';
import {
  buildDonationRequestSchema,
  rejectRequestSchema,
} from '@/lib/validation/requestSchemas';
import type {
  DonationDetailSafe,
  DonorIncomingRequestItem,
  OrganizationSummary,
  ReceiverMyRequestItem,
} from '@/types/database';

const mockUseAuth = vi.fn();
const mockFetchDetail = vi.fn();
const mockSubmitRequest = vi.fn();
const mockFetchIncoming = vi.fn();
const mockRespondRequest = vi.fn();
const mockFetchMyRequests = vi.fn();
const mockCancelMyRequest = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/lib/requestService', () => ({
  fetchDonationDetailSafe: (...args: unknown[]) => mockFetchDetail(...args),
  submitDonationRequest: (...args: unknown[]) => mockSubmitRequest(...args),
  fetchDonorIncomingRequests: (...args: unknown[]) => mockFetchIncoming(...args),
  respondToDonationRequest: (...args: unknown[]) => mockRespondRequest(...args),
  fetchReceiverMyRequests: (...args: unknown[]) => mockFetchMyRequests(...args),
  cancelMyDonationRequest: (...args: unknown[]) => mockCancelMyRequest(...args),
}));

const futureIso = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
const pastIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

const approvedOrg: OrganizationSummary = {
  id: 'org-1',
  owner_id: 'rec-1',
  name: 'Shelter Home for Elderly & Children',
  org_type: 'Shelter Home',
  registration_number: 'TN/2025/04789',
  verification_status: 'approved',
  rejection_reason: null,
  submitted_at: pastIso,
  reviewed_at: pastIso,
  verified_at: pastIso,
  updated_at: pastIso,
};

function makeDetail(overrides: Partial<DonationDetailSafe> = {}): DonationDetailSafe {
  return {
    id: 'don-1',
    donor_id: 'donor-1',
    donor_name: 'Aishwarya S.D',
    donor_trust_score: 82,
    category: 'food',
    title: 'Fresh Meals - 50 Packets',
    description: 'Freshly packed dinner meals.',
    quantity_total: 50,
    quantity_remaining: 20,
    quantity_unit: 'Packets',
    pricing_type: 'free',
    price_amount: 0,
    currency: 'INR',
    category_details: { packed_status: 'Packed' },
    pickup_city: 'Coimbatore',
    pickup_pincode: '641001',
    pickup_timings: '6:00 PM - 8:30 PM',
    collection_instructions: null,
    pickup_address: null,
    contact_name: null,
    contact_phone: null,
    status: 'active',
    expires_at: futureIso,
    published_at: pastIso,
    media_items: [],
    my_request_id: null,
    my_request_status: null,
    ...overrides,
  };
}

describe('Stage 7: Request & Rejection Validation Schemas', () => {
  it('validates requested quantity against remaining quantity and required request fields', () => {
    const schema = buildDonationRequestSchema(20);
    expect(
      schema.safeParse({
        requested_quantity: 10,
        beneficiary_count: 25,
        purpose: 'Community dinner',
        preferred_pickup_time: '6:30 PM',
        note: 'Bringing insulated boxes',
      }).success
    ).toBe(true);

    expect(
      schema.safeParse({
        requested_quantity: 25,
        beneficiary_count: 25,
        purpose: 'Community dinner',
        preferred_pickup_time: '6:30 PM',
      }).success
    ).toBe(false);

    expect(
      schema.safeParse({
        requested_quantity: 5,
        beneficiary_count: 0,
        purpose: 'Hi',
        preferred_pickup_time: '',
      }).success
    ).toBe(false);
  });

  it('requires a non-empty rejection reason', () => {
    expect(rejectRequestSchema.safeParse({ reason: '' }).success).toBe(false);
    expect(rejectRequestSchema.safeParse({ reason: 'Already committed nearby' }).success).toBe(true);
  });
});

describe('Stage 7: Receiver Request Flow & Privacy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('restricts unverified receivers on DonationDetailPage and blocks duplicate active requests', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: { id: 'rec-1', role: 'receiver', is_suspended: false },
      organization: { ...approvedOrg, verification_status: 'pending' },
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/discover/don-1']}>
        <Routes>
          <Route path="/discover/:id" element={<DonationDetailPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText(/Restricted actions locked until Verified/i)).toBeInTheDocument();
    expect(mockFetchDetail).not.toHaveBeenCalled();
    unmount();

    // Verified receiver with existing active request sees duplicate guard
    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: { id: 'rec-1', role: 'receiver', is_suspended: false },
      organization: approvedOrg,
    });
    mockFetchDetail.mockResolvedValue(makeDetail({ my_request_id: 'req-1', my_request_status: 'pending' }));

    render(
      <MemoryRouter initialEntries={['/discover/don-1']}>
        <Routes>
          <Route path="/discover/:id" element={<DonationDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Active Request Already Submitted/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Review & Submit Request/i })).not.toBeInTheDocument();
  });

  it('submits verified receiver request after confirmation modal', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: { id: 'rec-1', role: 'receiver', is_suspended: false },
      organization: approvedOrg,
    });
    mockFetchDetail.mockResolvedValue(makeDetail());
    mockSubmitRequest.mockResolvedValue({ id: 'req-9' });

    render(
      <MemoryRouter initialEntries={['/discover/don-1']}>
        <Routes>
          <Route path="/discover/:id" element={<DonationDetailPage />} />
          <Route path="/requests" element={<div>My Requests Route</div>} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Fresh Meals - 50 Packets')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Requested Quantity \(Packets\)/i), {
      target: { value: '15' },
    });
    fireEvent.change(screen.getByLabelText('Beneficiary Count *'), {
      target: { value: '30' },
    });
    fireEvent.change(screen.getByLabelText('Purpose *'), {
      target: { value: 'Shelter evening meal' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Review & Submit Request/i }));

    expect(screen.getByText('Confirm Donation Request')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Request' }));

    await waitFor(() => {
      expect(mockSubmitRequest).toHaveBeenCalledWith({
        donationId: 'don-1',
        requestedQuantity: 15,
        beneficiaryCount: 30,
        purpose: 'Shelter evening meal',
        preferredPickupTime: '6:00 PM - 8:30 PM',
        note: '',
      });
    });
    expect(screen.getByText('My Requests Route')).toBeInTheDocument();
  });

  it('masks pickup address until accepted on MyRequestsPage and supports cancellation', async () => {
    const myRequests: ReceiverMyRequestItem[] = [
      {
        id: 'req-pending',
        donation_id: 'don-1',
        donation_title: 'Bakery Bread',
        donation_category: 'bakery',
        quantity_unit: 'Loaves',
        pickup_city: 'Coimbatore',
        pickup_timings: '4 PM',
        expires_at: futureIso,
        pickup_address: null,
        contact_name: null,
        contact_phone: null,
        collection_instructions: null,
        requested_quantity: 10,
        beneficiary_count: 20,
        purpose: 'Breakfast',
        preferred_pickup_time: '4:30 PM',
        note: null,
        status: 'pending',
        rejection_reason: null,
        accepted_at: null,
        responded_at: null,
        collected_at: null,
        created_at: pastIso,
      },
      {
        id: 'req-accepted',
        donation_id: 'don-2',
        donation_title: 'Fresh Meals',
        donation_category: 'food',
        quantity_unit: 'Packets',
        pickup_city: 'Coimbatore',
        pickup_timings: '6 PM',
        expires_at: futureIso,
        pickup_address: '42 Race Course Rd, Coimbatore',
        contact_name: 'Aishwarya',
        contact_phone: '+91 98765 43210',
        collection_instructions: 'Gate 2',
        requested_quantity: 20,
        beneficiary_count: 25,
        purpose: 'Dinner',
        preferred_pickup_time: '6:30 PM',
        note: null,
        status: 'accepted',
        rejection_reason: null,
        accepted_at: pastIso,
        responded_at: pastIso,
        collected_at: null,
        created_at: pastIso,
      },
    ];

    mockFetchMyRequests.mockResolvedValue(myRequests);
    mockCancelMyRequest.mockResolvedValue({ id: 'req-pending', status: 'cancelled' });

    render(
      <MemoryRouter>
        <MyRequestsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Bakery Bread')).toBeInTheDocument();
    });

    expect(screen.getByText(/Pickup address stays masked until donor acceptance/i)).toBeInTheDocument();
    expect(screen.getByText('42 Race Course Rd, Coimbatore')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Cancel Request' })[0]);
    await waitFor(() => {
      expect(mockCancelMyRequest).toHaveBeenCalledWith('req-pending');
    });
  });
});

describe('Stage 7: Donor Acceptance, Rejection & Role Isolation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows donor to accept or reject with mandatory reason and surfaces concurrency errors', async () => {
    const incoming: DonorIncomingRequestItem[] = [
      {
        id: 'req-1',
        donation_id: 'don-1',
        donation_title: 'Fresh Meals - 50 Packets',
        donation_category: 'food',
        quantity_unit: 'Packets',
        donation_quantity_remaining: 20,
        donation_status: 'active',
        requester_id: 'rec-1',
        organization_id: 'org-1',
        organization_name: 'Shelter Home for Elderly & Children',
        organization_type: 'Shelter Home',
        organization_verification_status: 'approved',
        requested_quantity: 15,
        beneficiary_count: 30,
        purpose: 'Evening meal service',
        preferred_pickup_time: '6:30 PM',
        note: 'Van arriving at 6:30 PM',
        status: 'pending',
        rejection_reason: null,
        accepted_at: null,
        responded_at: null,
        collected_at: null,
        created_at: pastIso,
      },
    ];

    mockFetchIncoming.mockResolvedValue(incoming);
    mockRespondRequest
      .mockRejectedValueOnce(new Error('Insufficient remaining quantity (10 Packets left, 15 Packets requested).'))
      .mockResolvedValueOnce({ id: 'req-1', status: 'rejected' });

    render(
      <MemoryRouter>
        <IncomingRequestsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Shelter Home for Elderly & Children (Shelter Home)')).toBeInTheDocument();
    });

    // Server-side concurrency/quantity error surfaced accurately
    fireEvent.click(screen.getByRole('button', { name: 'Accept Request' }));
    await waitFor(() => {
      expect(screen.getByText(/Insufficient remaining quantity/i)).toBeInTheDocument();
    });

    // Reject enforces non-empty rejection reason
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Reject' }));
    expect(screen.getByText(/Provide a clear rejection reason/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Rejection Reason *'), {
      target: { value: 'Pickup slot already closed' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Reject' }));

    await waitFor(() => {
      expect(mockRespondRequest).toHaveBeenCalledWith({
        requestId: 'req-1',
        decision: 'rejected',
        rejectionReason: 'Pickup slot already closed',
      });
    });
  });

  it('prevents receivers from accessing donor IncomingRequestsPage', () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: { id: 'rec-1', role: 'receiver', is_suspended: false },
      organization: approvedOrg,
      loading: false,
      profileError: null,
      signOut: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={['/requests/incoming']}>
        <Routes>
          <Route path="/dashboard" element={<div>Receiver Dashboard</div>} />
          <Route element={<ProtectedRoute allowedRoles={['donor', 'admin']} />}>
            <Route path="/requests/incoming" element={<IncomingRequestsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Receiver Dashboard')).toBeInTheDocument();
  });
});

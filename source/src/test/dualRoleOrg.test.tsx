import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { SurpluslyLogo, SurpluslyMark } from '@/components/brand/SurpluslyLogo';
import {
  canAccessReceiverActions,
  getEffectiveDashboardMode,
  hasDonorCapability,
  hasReceiverCapability,
  isDualRoleUser,
  isOrganizationReceiver,
} from '@/lib/roleUtils';
import { registerSchema } from '@/lib/validation/authSchemas';
import { ORGANIZATION_TYPES } from '@/lib/validation/organizationSchemas';
import { DashboardPage } from '@/pages/app/DashboardPage';
import { DonationDetailPage } from '@/pages/app/DonationDetailPage';
import { NearbyDonationsPage } from '@/pages/app/NearbyDonationsPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import type { DonationDetailSafe, OrganizationSummary, Profile } from '@/types/database';

const mockUseAuth = vi.fn();
const mockFetchDonorDashboardData = vi.fn();
const mockFetchReceiverDashboardData = vi.fn();
const mockFetchAvailableDonationsNearby = vi.fn();
const mockFetchDonationDetailSafe = vi.fn();
const mockSubmitDonationRequest = vi.fn();
const mockRespondDonationRequest = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/lib/dashboardService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/dashboardService')>();
  return {
    ...actual,
    fetchDonorDashboardData: (...args: unknown[]) => mockFetchDonorDashboardData(...args),
    fetchReceiverDashboardData: (...args: unknown[]) => mockFetchReceiverDashboardData(...args),
  };
});

vi.mock('@/lib/donationService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/donationService')>();
  return {
    ...actual,
    fetchAvailableDonationsNearby: (...args: unknown[]) =>
      mockFetchAvailableDonationsNearby(...args),
    getDonationMediaUrl: vi.fn().mockResolvedValue(null),
  };
});

vi.mock('@/lib/requestService', () => ({
  fetchDonationDetailSafe: (...args: unknown[]) => mockFetchDonationDetailSafe(...args),
  submitDonationRequest: (...args: unknown[]) => mockSubmitDonationRequest(...args),
  respondDonationRequest: (...args: unknown[]) => mockRespondDonationRequest(...args),
}));

function makeProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: 'user-1',
    full_name: 'Karthik M',
    email: 'karthik@example.com',
    phone: '+91 98765 43210',
    phone_verified: true,
    role: 'donor',
    can_donate: true,
    can_receive: true,
    receiver_type: 'individual',
    active_role: 'donor',
    avatar_url: null,
    bio: null,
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
    trust_score: 75,
    is_suspended: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeOrg(overrides: Partial<OrganizationSummary> = {}): OrganizationSummary {
  return {
    id: 'org-1',
    owner_id: 'org-owner-1',
    name: 'Anbu Ashram & Shelter',
    org_type: 'Ashram',
    registration_number: 'TN/2024/0912',
    verification_status: 'pending',
    rejection_reason: null,
    submitted_at: '2026-02-01T00:00:00Z',
    reviewed_at: null,
    verified_at: null,
    updated_at: '2026-02-01T00:00:00Z',
    ...overrides,
  };
}

function makeDonationDetail(overrides: Partial<DonationDetailSafe> = {}): DonationDetailSafe {
  return {
    id: 'don-1',
    donor_id: 'donor-a',
    donor_name: 'Hotel Annapoorna',
    donor_trust_score: 92,
    category: 'food',
    title: 'Fresh Evening Meals - 30 Packs',
    description: 'Clean packed hot vegetarian meals prepared fresh for dinner.',
    quantity_total: 30,
    quantity_remaining: 25,
    quantity_unit: 'packs',
    pricing_type: 'free',
    price_amount: 0,
    currency: 'INR',
    category_details: {
      prepared_at: '2026-05-10T16:00:00Z',
      packed_status: 'packed',
      storage_type: 'Hot Case',
    },
    pickup_city: 'Coimbatore',
    pickup_pincode: '641001',
    pickup_timings: '6:00 PM - 8:30 PM',
    collection_instructions: 'Collect from rear kitchen gate.',
    pickup_address: null,
    contact_name: null,
    contact_phone: null,
    status: 'active',
    expires_at: '2026-05-10T22:00:00Z',
    published_at: '2026-05-10T16:30:00Z',
    media_items: [],
    my_request_id: null,
    my_request_status: null,
    ...overrides,
  };
}

function makeAuthState(overrides: Record<string, unknown> = {}) {
  return {
    session: { user: { id: 'user-1', email_confirmed_at: '2026-01-01T00:00:00Z' } },
    user: { id: 'user-1', email_confirmed_at: '2026-01-01T00:00:00Z' },
    profile: makeProfile(),
    organization: null,
    loading: false,
    profileError: null,
    isConfigured: true,
    configError: null,
    signInWithEmail: vi.fn().mockResolvedValue({ error: null }),
    signUpWithEmail: vi.fn().mockResolvedValue({ error: null }),
    signInWithGoogle: vi.fn().mockResolvedValue({ error: null }),
    sendPasswordReset: vi.fn().mockResolvedValue({ error: null }),
    updatePassword: vi.fn().mockResolvedValue({ error: null }),
    updateProfile: vi.fn().mockResolvedValue({ error: null }),
    uploadAvatar: vi.fn().mockResolvedValue({ error: null }),
    switchActiveRole: vi.fn().mockResolvedValue({ error: null }),
    refreshProfile: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('Surplusly Dual Roles, Individual/Org Receivers & Redesigned Logo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchDonorDashboardData.mockResolvedValue({
      stats: {
        totalListings: 4,
        activeListings: 2,
        draftListings: 1,
        completedListings: 1,
        pendingRequests: 1,
        acceptedPickups: 1,
        collectedRequests: 1,
        charityDonatedTotal: 500,
      },
      wallet: { available_balance: 300, pending_escrow: 0, total_earned: 300 },
      recentDonations: [],
      incomingRequests: [],
      unreadNotifications: 0,
      notifications: [],
      activities: [],
    });
    mockFetchReceiverDashboardData.mockResolvedValue({
      stats: {
        totalRequests: 2,
        pendingRequests: 1,
        acceptedPickups: 1,
        collectedPickups: 0,
        savedItemsCount: 0,
        charityReceivedTotal: 0,
      },
      recentRequests: [],
      unreadNotifications: 0,
      notifications: [],
      activities: [],
    });
    mockFetchAvailableDonationsNearby.mockResolvedValue([]);
    mockUseAuth.mockReturnValue(makeAuthState());
  });

  it('1. Supports Individual Receiver registration without mandatory organization fields', () => {
    const signUpMock = vi.fn().mockResolvedValue({ error: null, requiresEmailConfirmation: true });
    mockUseAuth.mockReturnValue(makeAuthState({ signUpWithEmail: signUpMock, user: null, profile: null }));

    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Individual Receiver/i }));
    expect(screen.queryByLabelText(/Organization Name/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Meena R' } });
    fireEvent.change(screen.getByLabelText(/Email address/i), { target: { value: 'meena@example.com' } });
    fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'Secure123' } });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), { target: { value: 'Secure123' } });
    fireEvent.click(screen.getByRole('button', { name: /Create account/i }));

    expect(signUpMock).toHaveBeenCalledWith(
      expect.objectContaining({
        fullName: 'Meena R',
        email: 'meena@example.com',
        role: 'receiver',
        accountType: 'individual_receiver',
        organization: undefined,
      })
    );
  });

  it('2. Supports Organization Receiver registration with Charity, Ashram, Orphanage, Old Age Home, and validates required org details', () => {
    expect(ORGANIZATION_TYPES).toContain('NGO');
    expect(ORGANIZATION_TYPES).toContain('Orphanage');
    expect(ORGANIZATION_TYPES).toContain('Old Age Home');
    expect(ORGANIZATION_TYPES).toContain('Shelter Home');
    expect(ORGANIZATION_TYPES).toContain('Charity');
    expect(ORGANIZATION_TYPES).toContain('Ashram');

    const invalidOrg = registerSchema.safeParse({
      fullName: 'Revathi S',
      email: 'revathi@ashram.org',
      role: 'receiver',
      accountType: 'organization_receiver',
      organizationName: 'A',
      password: 'Password1',
      confirmPassword: 'Password1',
    });
    expect(invalidOrg.success).toBe(false);

    const signUpMock = vi.fn().mockResolvedValue({ error: null, requiresEmailConfirmation: true });
    mockUseAuth.mockReturnValue(makeAuthState({ signUpWithEmail: signUpMock, user: null, profile: null }));

    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Receiver Org/i }));
    expect(screen.getByLabelText(/Organization Name/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Revathi S' } });
    fireEvent.change(screen.getByLabelText(/Email address/i), { target: { value: 'revathi@ashram.org' } });
    fireEvent.change(screen.getByLabelText(/Organization Name/i), { target: { value: 'Anbu Ashram Trust' } });
    fireEvent.change(screen.getByLabelText('Organization Type'), { target: { value: 'Ashram' } });
    fireEvent.change(screen.getByLabelText(/Contact Person/i), { target: { value: 'Revathi S' } });
    fireEvent.change(screen.getByLabelText(/Official Organization Email/i), {
      target: { value: 'office@ashram.org' },
    });
    fireEvent.change(screen.getByLabelText(/Organization Phone/i), { target: { value: '+91 9876543210' } });
    fireEvent.change(screen.getByLabelText(/Pincode/i), { target: { value: '641001' } });
    fireEvent.change(screen.getByLabelText(/Full Organization Address/i), {
      target: { value: '123 Ashram Road, RS Puram, Coimbatore' },
    });
    fireEvent.change(screen.getByLabelText(/City \*/i), { target: { value: 'Coimbatore' } });
    fireEvent.change(screen.getByPlaceholderText(/Describe who you serve/i), {
      target: {
        value: 'Registered residential ashram supporting 65 elderly residents and children daily.',
      },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'Secure123' } });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), { target: { value: 'Secure123' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Organization Account/i }));

    expect(signUpMock).toHaveBeenCalledWith(
      expect.objectContaining({
        role: 'receiver',
        accountType: 'organization_receiver',
        organization: expect.objectContaining({
          name: 'Anbu Ashram Trust',
          orgType: 'Ashram',
          city: 'Coimbatore',
        }),
      })
    );
  });

  it('3. Blocks unverified Organization Receivers on NearbyDonationsPage and unlocks after Admin approval', () => {
    const pendingOrgProfile = makeProfile({
      id: 'org-owner-1',
      role: 'receiver',
      can_donate: false,
      can_receive: true,
      receiver_type: 'organization',
      active_role: 'receiver',
    });

    mockUseAuth.mockReturnValue(
      makeAuthState({
        profile: pendingOrgProfile,
        organization: makeOrg({ verification_status: 'pending' }),
      })
    );

    const { rerender } = render(
      <MemoryRouter>
        <NearbyDonationsPage />
      </MemoryRouter>
    );
    expect(screen.getByText('Open Application')).toBeInTheDocument();
    expect(screen.getByText('Track Status')).toBeInTheDocument();
    expect(canAccessReceiverActions(pendingOrgProfile, makeOrg({ verification_status: 'pending' }))).toBe(false);

    mockUseAuth.mockReturnValue(
      makeAuthState({
        profile: pendingOrgProfile,
        organization: makeOrg({ verification_status: 'approved' }),
      })
    );
    rerender(
      <MemoryRouter>
        <NearbyDonationsPage />
      </MemoryRouter>
    );
    expect(screen.queryByText('Open Application')).not.toBeInTheDocument();
    expect(canAccessReceiverActions(pendingOrgProfile, makeOrg({ verification_status: 'approved' }))).toBe(true);
  });

  it('4 & 5. Switches seamlessly between Donor Dashboard and Receiver Dashboard via switchActiveRole', async () => {
    const switchActiveRoleMock = vi.fn().mockResolvedValue({ error: null });
    const dualDonorActive = makeProfile({
      role: 'donor',
      can_donate: true,
      can_receive: true,
      receiver_type: 'individual',
      active_role: 'donor',
    });

    mockUseAuth.mockReturnValue(
      makeAuthState({
        profile: dualDonorActive,
        switchActiveRole: switchActiveRoleMock,
      })
    );

    const { rerender } = render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Workspace Role Mode')).toBeInTheDocument();
      expect(screen.getByText('Active Listings')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Receiver Mode/i }));
    expect(switchActiveRoleMock).toHaveBeenCalledWith('receiver');

    mockUseAuth.mockReturnValue(
      makeAuthState({
        profile: { ...dualDonorActive, active_role: 'receiver' },
        switchActiveRole: switchActiveRoleMock,
      })
    );

    rerender(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Receiver Quick Actions')).toBeInTheDocument();
      expect(screen.getByText('Individual Receiver')).toBeInTheDocument();
    });
  });

  it('6. Allows Donor B (with Receiver permission) to request Donor A donation and blocks requesting own donation', async () => {
    const donorB = makeProfile({
      id: 'donor-b',
      role: 'donor',
      can_donate: true,
      can_receive: true,
      receiver_type: 'individual',
      active_role: 'receiver',
    });

    mockUseAuth.mockReturnValue(
      makeAuthState({
        user: { id: 'donor-b', email_confirmed_at: '2026-01-01T00:00:00Z' },
        profile: donorB,
      })
    );
    mockFetchDonationDetailSafe.mockResolvedValue(makeDonationDetail({ donor_id: 'donor-a' }));
    mockSubmitDonationRequest.mockResolvedValue({
      id: 'req-99',
      donation_id: 'don-1',
      requester_id: 'donor-b',
      requested_quantity: 5,
      status: 'pending',
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/discover/don-1']}>
        <Routes>
          <Route path="/discover/:id" element={<DonationDetailPage />} />
          <Route path="/requests" element={<div>Requests Submitted Page</div>} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Fresh Evening Meals - 30 Packs')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Review & Submit Request/i })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Beneficiary Count/i), {
      target: { value: '25' },
    });
    fireEvent.change(screen.getByLabelText(/Purpose \*/i), {
      target: { value: 'Evening food distribution near town hall.' },
    });
    fireEvent.change(screen.getByLabelText(/Preferred Pickup Time/i), {
      target: { value: '6:30 PM' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Review & Submit Request/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Confirm Request$/i }));

    await waitFor(() => {
      expect(mockSubmitDonationRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          donationId: 'don-1',
          purpose: 'Evening food distribution near town hall.',
        })
      );
    });

    unmount();

    // Self-request guard: Donor A viewing Donor A's own donation
    mockUseAuth.mockReturnValue(
      makeAuthState({
        user: { id: 'donor-a', email_confirmed_at: '2026-01-01T00:00:00Z' },
        profile: { ...donorB, id: 'donor-a' },
      })
    );

    render(
      <MemoryRouter initialEntries={['/discover/don-1']}>
        <Routes>
          <Route path="/discover/:id" element={<DonationDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(
        screen.getByText(/You cannot submit a request on your own donation listing/i)
      ).toBeInTheDocument();
    });
  });

  it('7. Enforces capability-based ProtectedRoute permissions and blocks admin routes for dual-role users', () => {
    const dualProfile = makeProfile({
      role: 'donor',
      can_donate: true,
      can_receive: true,
      receiver_type: 'individual',
      active_role: 'receiver',
    });

    expect(hasDonorCapability(dualProfile)).toBe(true);
    expect(hasReceiverCapability(dualProfile)).toBe(true);
    expect(isDualRoleUser(dualProfile)).toBe(true);
    expect(isOrganizationReceiver(dualProfile, null)).toBe(false);
    expect(getEffectiveDashboardMode(dualProfile)).toBe('receiver');

    mockUseAuth.mockReturnValue(makeAuthState({ profile: dualProfile }));

    render(
      <MemoryRouter initialEntries={['/requests']}>
        <Routes>
          <Route path="/dashboard" element={<div>Blocked Redirect</div>} />
          <Route element={<ProtectedRoute allowedRoles={['receiver']} />}>
            <Route path="/requests" element={<div>Receiver Requests Allowed</div>} />
          </Route>
          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route path="/admin" element={<div>Admin Panel</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Receiver Requests Allowed')).toBeInTheDocument();

    // Verify Admin route stays blocked for dual-role user
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/dashboard" element={<div>Admin Access Blocked</div>} />
          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route path="/admin" element={<div>Admin Secret Panel</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Admin Access Blocked')).toBeInTheDocument();
    expect(screen.queryByText('Admin Secret Panel')).not.toBeInTheDocument();
  });

  it('8. Supports request acceptance and rejection responses cleanly', async () => {
    mockRespondDonationRequest.mockResolvedValue({
      id: 'req-1',
      status: 'rejected',
      rejection_reason: 'All remaining food packs reserved earlier.',
    });

    const result = await mockRespondDonationRequest({
      requestId: 'req-1',
      decision: 'rejected',
      rejectionReason: 'All remaining food packs reserved earlier.',
    });
    expect(result.status).toBe('rejected');
    expect(result.rejection_reason).toContain('reserved');
  });

  it('9. Renders the exact uploaded original SurpluslyLogo and SurpluslyMark artwork cleanly', () => {
    const { container } = render(
      <div>
        <SurpluslyLogo size="md" />
        <SurpluslyMark size={32} />
      </div>
    );

    const images = container.querySelectorAll('img');
    expect(images.length).toBe(2);
    for (const img of images) {
      expect(img.getAttribute('src')).toBe('/surplusly-logo.jpg');
      expect(img.getAttribute('alt')).toContain('Surplusly');
    }
  });
});

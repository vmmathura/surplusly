import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DashboardPage } from '@/pages/app/DashboardPage';
import type { DonorDashboardData, ReceiverDashboardData } from '@/lib/dashboardService';
import type { OrganizationSummary, Profile } from '@/types/database';

const mockUseAuth = vi.fn();
const mockFetchDonor = vi.fn();
const mockFetchReceiver = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/lib/dashboardService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/dashboardService')>();
  return {
    ...actual,
    fetchDonorDashboardData: (...args: unknown[]) => mockFetchDonor(...args),
    fetchReceiverDashboardData: (...args: unknown[]) => mockFetchReceiver(...args),
  };
});

function makeProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: 'user-1',
    full_name: 'Aishwarya S.D',
    email: 'aishwarya@example.com',
    phone: '+91 98765 43210',
    phone_verified: true,
    role: 'donor',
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

const sampleDonorData: DonorDashboardData = {
  stats: {
    totalListings: 2,
    activeListings: 1,
    draftListings: 1,
    completedListings: 0,
    pendingRequests: 1,
    acceptedPickups: 0,
    collectedRequests: 3,
    charityDonatedTotal: 1500,
  },
  wallet: {
    available_balance: 450,
    pending_escrow: 200,
    total_earned: 650,
  },
  recentDonations: [
    {
      id: 'don-1',
      donor_id: 'user-1',
      category: 'food',
      title: 'Fresh Meals - 50 Packets',
      description: 'Cooked rice and sambar',
      quantity_total: 50,
      quantity_remaining: 20,
      quantity_unit: 'Packets',
      pricing_type: 'free',
      price_amount: 0,
      currency: 'INR',
      category_details: {},
      pickup_address: '123 Main Rd',
      pickup_city: 'Coimbatore',
      pickup_pincode: '641001',
      pickup_lat: 11.0168,
      pickup_lng: 76.9558,
      contact_name: 'Aishwarya S.D',
      contact_phone: '+91 98765 43210',
      pickup_timings: '4 PM - 8 PM',
      collection_instructions: null,
      status: 'active',
      is_duplicate_flagged: false,
      expires_at: '2026-12-12T23:00:00Z',
      published_at: '2026-12-12T10:05:00Z',
      created_at: '2026-12-12T10:00:00Z',
      updated_at: '2026-12-12T10:00:00Z',
    },
  ],
  incomingRequests: [
    {
      id: 'req-1',
      donation_id: 'don-1',
      requester_id: 'org-user-1',
      organization_id: 'org-1',
      requested_quantity: 20,
      preferred_pickup_time: '6:00 PM',
      note: 'Shelter dinner',
      status: 'pending',
      payment_status: 'not_required',
      amount_paid: 0,
      created_at: '2026-12-12T11:00:00Z',
      updated_at: '2026-12-12T11:00:00Z',
      donationTitle: 'Fresh Meals - 50 Packets',
      donationCategory: 'food',
      quantityUnit: 'Packets',
    },
  ],
  unreadNotifications: 1,
  notifications: [
    {
      id: 'n-1',
      user_id: 'user-1',
      type: 'request_received',
      title: 'New request received',
      body: 'Shelter Home requested 20 Packets.',
      is_read: false,
      created_at: '2026-12-12T11:05:00Z',
    },
  ],
  activities: [
    {
      id: 'a-1',
      user_id: 'user-1',
      action_type: 'account_registered',
      entity_type: 'profile',
      entity_id: 'user-1',
      metadata: {},
      created_at: '2026-12-12T09:00:00Z',
    },
  ],
};

const emptyReceiverData: ReceiverDashboardData = {
  stats: {
    totalRequests: 0,
    pendingRequests: 0,
    acceptedPickups: 0,
    collectedPickups: 0,
    savedItemsCount: 0,
    charityReceivedTotal: 0,
  },
  recentRequests: [],
  unreadNotifications: 0,
  notifications: [],
  activities: [],
};

describe('Stage 4: Donor & Receiver Dashboards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders DonorDashboard with real database stats, listings, incoming requests, and separate wallet', async () => {
    mockFetchDonor.mockResolvedValue(sampleDonorData);
    mockUseAuth.mockReturnValue({
      user: { id: 'user-1', email_confirmed_at: '2026-01-01T00:00:00Z' },
      profile: makeProfile({ role: 'donor' }),
      organization: null,
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Your Donation Listings')).toBeInTheDocument();
    });

    expect(mockFetchDonor).toHaveBeenCalledWith('user-1');
    expect(screen.getAllByText('Fresh Meals - 50 Packets').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Non-Food Sales Wallet')).toBeInTheDocument();
    expect(screen.getByText(/₹450/)).toBeInTheDocument();
    expect(screen.getByText(/Separate from charity/)).toBeInTheDocument();
    expect(screen.getByText('New request received')).toBeInTheDocument();
  });

  it('renders ReceiverDashboard with verification gate and honest empty states', async () => {
    mockFetchReceiver.mockResolvedValue(emptyReceiverData);
    const pendingOrg: OrganizationSummary = {
      id: 'org-1',
      owner_id: 'rec-1',
      name: 'Shelter Home for Elderly & Children',
      org_type: 'Shelter Home',
      registration_number: 'TN/2025/04789',
      verification_status: 'pending',
      rejection_reason: null,
      submitted_at: '2026-12-12T00:00:00Z',
      reviewed_at: null,
      verified_at: null,
      updated_at: '2026-12-12T00:00:00Z',
    };

    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1', email_confirmed_at: '2026-01-01T00:00:00Z' },
      profile: makeProfile({ id: 'rec-1', role: 'receiver', full_name: 'Revathi S' }),
      organization: pendingOrg,
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Shelter Home for Elderly & Children/)).toBeInTheDocument();
    });

    expect(mockFetchReceiver).toHaveBeenCalledWith('rec-1', 'org-1');
    expect(screen.getByText(/manual Admin review/i)).toBeInTheDocument();
    expect(screen.getByText('No requests submitted yet')).toBeInTheDocument();
    expect(screen.getByText('Receiver Quick Actions')).toBeInTheDocument();
  });

  it('displays accurate error state when Supabase query fails', async () => {
    mockFetchDonor.mockRejectedValue(new Error('Database connection error'));
    mockUseAuth.mockReturnValue({
      user: { id: 'user-1', email_confirmed_at: '2026-01-01T00:00:00Z' },
      profile: makeProfile({ role: 'donor' }),
      organization: null,
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Could not load dashboard metrics')).toBeInTheDocument();
    });
    expect(screen.getByText('Database connection error')).toBeInTheDocument();
  });
});

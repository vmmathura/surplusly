import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { CreateDonationPage } from '@/pages/app/CreateDonationPage';
import { MyDonationsPage } from '@/pages/app/MyDonationsPage';
import { NearbyDonationsPage } from '@/pages/app/NearbyDonationsPage';
import {
  deriveDonorDisplayStatus,
  donationPublishSchema,
  validateCategoryDetails,
  validateDonationMediaFile,
} from '@/lib/validation/donationSchemas';
import type { DonationRow, OrganizationSummary } from '@/types/database';

const mockUseAuth = vi.fn();
const mockSaveDonation = vi.fn();
const mockPublishDonation = vi.fn();
const mockFetchDonorDonations = vi.fn();
const mockCancelDonation = vi.fn();
const mockDeleteDraft = vi.fn();
const mockFetchNearby = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/lib/donationService', () => ({
  saveDonationRecord: (...args: unknown[]) => mockSaveDonation(...args),
  publishDonationListing: (...args: unknown[]) => mockPublishDonation(...args),
  fetchDonorDonationsWithDetails: (...args: unknown[]) => mockFetchDonorDonations(...args),
  cancelDonationListing: (...args: unknown[]) => mockCancelDonation(...args),
  deleteDonationDraft: (...args: unknown[]) => mockDeleteDraft(...args),
  toggleDonationAvailability: vi.fn(),
  fetchDonationById: vi.fn(),
  uploadDonationMediaFile: vi.fn(),
  deleteDonationMediaFile: vi.fn(),
  getDonationMediaUrl: (path: string) => `https://cdn.example.com/${path}`,
  fetchAvailableDonationsNearby: (...args: unknown[]) => mockFetchNearby(...args),
}));

const futureIso = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();
const pastIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

function makeDonation(overrides: Partial<DonationRow> = {}): DonationRow {
  return {
    id: 'don-1',
    donor_id: 'donor-1',
    category: 'food',
    title: 'Fresh Meals - 50 Packets',
    description: 'Freshly prepared rice and sambar in hygienic containers.',
    quantity_total: 50,
    quantity_remaining: 50,
    quantity_unit: 'Packets',
    pricing_type: 'free',
    price_amount: 0,
    currency: 'INR',
    category_details: {},
    pickup_address: '123 Secret Street',
    pickup_city: 'Coimbatore',
    pickup_pincode: '641001',
    pickup_lat: 11.0168,
    pickup_lng: 76.9558,
    contact_name: 'Aishwarya',
    contact_phone: '+91 98765 43210',
    pickup_timings: '5 PM - 8 PM',
    collection_instructions: null,
    status: 'active',
    is_duplicate_flagged: false,
    expires_at: futureIso,
    published_at: pastIso,
    created_at: pastIso,
    updated_at: pastIso,
    ...overrides,
  };
}

describe('Stage 6: Category Validation, Food Always Free & Media Rules', () => {
  it('enforces food, bakery, and packaged_food are ALWAYS free and rejects low_price', () => {
    for (const foodCat of ['food', 'bakery', 'packaged_food'] as const) {
      const details =
        foodCat === 'food'
          ? {
              preparation_datetime: pastIso,
              collection_deadline: futureIso,
              packed_status: 'Packed',
              storage_details: 'Room Temperature',
            }
          : foodCat === 'bakery'
            ? {
                baked_datetime: pastIso,
                collection_deadline: futureIso,
                packed_status: 'Packed',
                storage_details: 'Room Temperature',
              }
            : {
                brand_name: 'Britannia',
                expiry_date: futureDate,
                collection_deadline: futureIso,
                seal_status: 'Factory Sealed',
                storage_details: 'Dry / Cool Place',
              };

      const pricedFood = donationPublishSchema.safeParse({
        category: foodCat,
        title: 'Surplus Food Pack',
        quantity_total: 10,
        quantity_unit: 'Packets',
        description: 'Fresh surplus available for pickup.',
        pricing_type: 'low_price',
        price_amount: 50,
        pickup_address: '123 Main St',
        pickup_city: 'Coimbatore',
        pickup_pincode: '641001',
        pickup_lat: 11.0168,
        pickup_lng: 76.9558,
        contact_name: 'Donor',
        contact_phone: '+91 98765 43210',
        pickup_timings: '5 PM - 7 PM',
        expires_at: futureIso,
        category_details: details,
      });
      expect(pricedFood.success).toBe(false);
    }
  });

  it('validates all non-food categories and rejects invalid quantities or past deadlines', () => {
    expect(
      validateCategoryDetails('electronics', {
        brand_model: 'Dell Latitude',
        condition: 'Good',
        working_status: 'Fully Working',
      }).success
    ).toBe(true);

    expect(
      validateCategoryDetails('clothes', {
        clothing_type: 'Winter Wear',
        size_range: 'L',
        gender_target: 'Unisex',
        condition: 'Clean & Wearable',
        washed_sanitized: false,
      }).success
    ).toBe(false);

    expect(
      validateCategoryDetails('books', {
        book_genre_subject: 'Academic / Textbooks',
        language: 'English',
        condition: 'Good',
      }).success
    ).toBe(true);

    expect(
      validateCategoryDetails('stationery', {
        item_subtype: 'Notebooks',
        condition: 'Brand New',
      }).success
    ).toBe(true);

    expect(
      validateCategoryDetails('household', {
        item_type: 'Kitchenware',
        condition: 'Good',
      }).success
    ).toBe(true);

    expect(
      validateCategoryDetails('other', {
        item_type_label: 'Wheelchair',
        condition: 'Good',
      }).success
    ).toBe(true);

    // Zero quantity & expired deadline fail publish validation
    const expiredListing = donationPublishSchema.safeParse({
      category: 'electronics',
      title: 'Working Laptop',
      quantity_total: 0,
      quantity_unit: 'Pieces',
      description: 'Good laptop with charger included.',
      pricing_type: 'low_price',
      price_amount: 2500,
      pickup_address: '123 Main St',
      pickup_city: 'Coimbatore',
      pickup_pincode: '641001',
      pickup_lat: 11.0168,
      pickup_lng: 76.9558,
      contact_name: 'Donor',
      contact_phone: '+91 98765 43210',
      pickup_timings: '5 PM - 7 PM',
      expires_at: pastIso,
      category_details: {
        brand_model: 'Dell 5410',
        condition: 'Good',
        working_status: 'Fully Working',
      },
    });
    expect(expiredListing.success).toBe(false);
  });

  it('enforces photo & video MIME types and size limits', () => {
    const okImg = new File(['img'], 'meal.jpg', { type: 'image/jpeg' });
    expect(validateDonationMediaFile(okImg, 'image')).toBeNull();

    const bigImg = new File([new Uint8Array(5 * 1024 * 1024 + 5)], 'big.png', {
      type: 'image/png',
    });
    expect(validateDonationMediaFile(bigImg, 'image')).toMatch(/5 MB/);

    const badVideo = new File(['vid'], 'clip.avi', { type: 'video/x-msvideo' });
    expect(validateDonationMediaFile(badVideo, 'video')).toMatch(/MP4 or WEBM/);
  });

  it('derives all 8 Donor display statuses accurately', () => {
    expect(deriveDonorDisplayStatus(makeDonation({ status: 'draft' }), [])).toBe('Draft');
    expect(deriveDonorDisplayStatus(makeDonation({ status: 'active' }), [])).toBe('Published');
    expect(
      deriveDonorDisplayStatus(makeDonation({ status: 'active' }), [{ status: 'pending' }])
    ).toBe('Requested');
    expect(
      deriveDonorDisplayStatus(makeDonation({ status: 'active', quantity_remaining: 10 }), [
        { status: 'accepted' },
      ])
    ).toBe('Accepted');
    expect(
      deriveDonorDisplayStatus(makeDonation({ status: 'reserved', quantity_remaining: 0 }), [
        { status: 'accepted' },
      ])
    ).toBe('Ready for Pickup');
    expect(deriveDonorDisplayStatus(makeDonation({ status: 'completed' }), [])).toBe('Collected');
    expect(deriveDonorDisplayStatus(makeDonation({ status: 'cancelled' }), [])).toBe('Cancelled');
    expect(
      deriveDonorDisplayStatus(makeDonation({ status: 'active', expires_at: pastIso }), [])
    ).toBe('Expired');
  });
});

describe('Stage 6: Create Donation, My Donations & Receiver Discovery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('locks food pricing to free in CreateDonationPage and supports saving drafts', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'donor-1' },
      profile: {
        id: 'donor-1',
        role: 'donor',
        full_name: 'Aishwarya S.D',
        phone: '+91 98765 43210',
        default_city: 'Coimbatore',
      },
    });
    mockSaveDonation.mockResolvedValue(makeDonation({ status: 'draft' }));

    render(
      <MemoryRouter>
        <CreateDonationPage />
      </MemoryRouter>
    );

    // Food category hides Sell at Low Price
    expect(screen.queryByRole('button', { name: /Sell at Low Price/i })).not.toBeInTheDocument();
    expect(screen.getByText(/selling price and wallet earnings are disabled/i)).toBeInTheDocument();

    // Switching to Electronics unlocks Sell at Low Price
    fireEvent.change(screen.getByLabelText('Select Category *'), {
      target: { value: 'electronics' },
    });
    expect(screen.getByRole('button', { name: /Sell at Low Price/i })).toBeInTheDocument();

    // Save as Draft persists via saveDonationRecord
    fireEvent.change(screen.getByLabelText('Item / Food Name *'), {
      target: { value: 'Study Laptop' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save as Draft/i }));

    await waitFor(() => {
      expect(mockSaveDonation).toHaveBeenCalled();
    });
    expect(screen.getByText(/Draft saved cleanly/i)).toBeInTheDocument();
  });

  it('renders MyDonationsPage with filters and allows cancelling an active listing', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'donor-1' },
      profile: { id: 'donor-1', role: 'donor' },
    });
    mockFetchDonorDonations.mockResolvedValue([
      { donation: makeDonation(), media: [], requests: [] },
    ]);
    mockCancelDonation.mockResolvedValue(makeDonation({ status: 'cancelled' }));

    render(
      <MemoryRouter>
        <MyDonationsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Fresh Meals - 50 Packets')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(mockCancelDonation).toHaveBeenCalledWith('don-1', 'donor-1');
    });
  });

  it('blocks receivers from donor creation routes and restricts unverified receivers on discovery', async () => {
    const pendingOrg: OrganizationSummary = {
      id: 'org-1',
      owner_id: 'rec-1',
      name: 'Shelter Home',
      org_type: 'Shelter Home',
      registration_number: 'TN/2025/04789',
      verification_status: 'pending',
      rejection_reason: null,
      submitted_at: pastIso,
      reviewed_at: null,
      verified_at: null,
      updated_at: pastIso,
    };

    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: { id: 'rec-1', role: 'receiver', is_suspended: false },
      organization: pendingOrg,
      loading: false,
      profileError: null,
      signOut: vi.fn(),
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/donate/new']}>
        <Routes>
          <Route path="/dashboard" element={<div>Receiver Dashboard</div>} />
          <Route element={<ProtectedRoute allowedRoles={['donor', 'admin']} />}>
            <Route path="/donate/new" element={<CreateDonationPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Receiver Dashboard')).toBeInTheDocument();
    unmount();

    // Unverified receiver sees VerificationGateNotice on /discover instead of querying feed
    render(
      <MemoryRouter>
        <NearbyDonationsPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/Restricted actions locked until Verified/i)).toBeInTheDocument();
    expect(mockFetchNearby).not.toHaveBeenCalled();
  });

  it('shows verified 15 km listings without exposing exact pickup_address and handles errors', async () => {
    const approvedOrg: OrganizationSummary = {
      id: 'org-1',
      owner_id: 'rec-1',
      name: 'Shelter Home',
      org_type: 'Shelter Home',
      registration_number: 'TN/2025/04789',
      verification_status: 'approved',
      rejection_reason: null,
      submitted_at: pastIso,
      reviewed_at: pastIso,
      verified_at: pastIso,
      updated_at: pastIso,
    };

    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: { id: 'rec-1', role: 'receiver', is_suspended: false },
      organization: approvedOrg,
    });

    mockFetchNearby.mockResolvedValueOnce([
      {
        id: 'don-1',
        donor_id: 'donor-1',
        category: 'food',
        title: 'Fresh Meals - 50 Packets',
        description: 'Fresh meals ready.',
        quantity_total: 50,
        quantity_remaining: 50,
        quantity_unit: 'Packets',
        pricing_type: 'free',
        price_amount: 0,
        currency: 'INR',
        category_details: {},
        pickup_city: 'Coimbatore',
        pickup_pincode: '641001',
        pickup_timings: '5 PM - 8 PM',
        status: 'active',
        expires_at: futureIso,
        published_at: pastIso,
        distance_km: 1.8,
        cover_image_path: null,
      },
    ]);

    const { unmount } = render(
      <MemoryRouter>
        <NearbyDonationsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Fresh Meals - 50 Packets')).toBeInTheDocument();
    });
    expect(screen.getByText(/1\.8 km/)).toBeInTheDocument();
    expect(screen.queryByText(/123 Secret Street/)).not.toBeInTheDocument();
    unmount();

    mockFetchNearby.mockRejectedValueOnce(new Error('RPC timeout'));
    render(
      <MemoryRouter>
        <NearbyDonationsPage />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByText('RPC timeout')).toBeInTheDocument();
    });
  });
});

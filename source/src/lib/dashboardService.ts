import { supabase } from '@/lib/supabase';
import type {
  ActivityLogRow,
  DonationCategory,
  DonationRequestRow,
  DonationRow,
  NotificationRow,
  SalesWalletRow,
} from '@/types/database';

export const CATEGORY_LABELS: Record<DonationCategory, string> = {
  food: 'Food',
  bakery: 'Bakery',
  packaged_food: 'Packaged Food',
  electronics: 'Electronics',
  clothes: 'Clothes',
  books: 'Books',
  stationery: 'Stationery',
  household: 'Household',
  other: 'Other',
};

export interface DonorDashboardData {
  stats: {
    totalListings: number;
    activeListings: number;
    draftListings: number;
    completedListings: number;
    pendingRequests: number;
    acceptedPickups: number;
    collectedRequests: number;
    charityDonatedTotal: number;
  };
  wallet: Pick<SalesWalletRow, 'available_balance' | 'pending_escrow' | 'total_earned'>;
  recentDonations: DonationRow[];
  incomingRequests: Array<
    DonationRequestRow & {
      donationTitle: string;
      donationCategory: DonationCategory;
      quantityUnit: string;
    }
  >;
  unreadNotifications: number;
  notifications: NotificationRow[];
  activities: ActivityLogRow[];
}

export interface ReceiverDashboardData {
  stats: {
    totalRequests: number;
    pendingRequests: number;
    acceptedPickups: number;
    collectedPickups: number;
    savedItemsCount: number;
    charityReceivedTotal: number;
  };
  recentRequests: Array<
    DonationRequestRow & {
      donationTitle?: string;
    }
  >;
  unreadNotifications: number;
  notifications: NotificationRow[];
  activities: ActivityLogRow[];
}

export async function fetchDonorDashboardData(userId: string): Promise<DonorDashboardData> {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }

  const [donationsRes, walletRes, charityRes, notifRes, activityRes] = await Promise.all([
    supabase
      .from('donations')
      .select('*')
      .eq('donor_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('sales_wallets')
      .select('available_balance, pending_escrow, total_earned')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('charity_donations')
      .select('amount, status')
      .eq('donor_id', userId)
      .eq('status', 'succeeded'),
    supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(5),
    supabase
      .from('activity_logs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(5),
  ]);

  if (donationsRes.error) throw new Error(donationsRes.error.message);
  if (walletRes.error) throw new Error(walletRes.error.message);
  if (charityRes.error) throw new Error(charityRes.error.message);
  if (notifRes.error) throw new Error(notifRes.error.message);
  if (activityRes.error) throw new Error(activityRes.error.message);

  const donations = donationsRes.data ?? [];
  const donationIds = donations.map((d) => d.id);
  const donationById = new Map(donations.map((d) => [d.id, d]));

  let requests: DonationRequestRow[] = [];
  if (donationIds.length > 0) {
    const reqRes = await supabase
      .from('donation_requests')
      .select('*')
      .in('donation_id', donationIds)
      .order('created_at', { ascending: false });

    if (reqRes.error) throw new Error(reqRes.error.message);
    requests = reqRes.data ?? [];
  }

  const unreadRes = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('is_read', false);

  const charityTotal = (charityRes.data ?? []).reduce(
    (sum, item) => sum + Number(item.amount ?? 0),
    0
  );

  return {
    stats: {
      totalListings: donations.length,
      activeListings: donations.filter((d) => d.status === 'active' || d.status === 'reserved')
        .length,
      draftListings: donations.filter((d) => d.status === 'draft').length,
      completedListings: donations.filter((d) => d.status === 'completed').length,
      pendingRequests: requests.filter((r) => r.status === 'pending').length,
      acceptedPickups: requests.filter(
        (r) => r.status === 'accepted' || r.status === 'ready_for_pickup'
      ).length,
      collectedRequests: requests.filter((r) => r.status === 'collected').length,
      charityDonatedTotal: charityTotal,
    },
    wallet: {
      available_balance: Number(walletRes.data?.available_balance ?? 0),
      pending_escrow: Number(walletRes.data?.pending_escrow ?? 0),
      total_earned: Number(walletRes.data?.total_earned ?? 0),
    },
    recentDonations: donations.slice(0, 5),
    incomingRequests: requests.slice(0, 5).map((req) => {
      const parent = donationById.get(req.donation_id);
      return {
        ...req,
        donationTitle: parent?.title ?? 'Donation Item',
        donationCategory: parent?.category ?? 'other',
        quantityUnit: parent?.quantity_unit ?? 'units',
      };
    }),
    unreadNotifications: unreadRes.count ?? 0,
    notifications: notifRes.data ?? [],
    activities: activityRes.data ?? [],
  };
}

export async function fetchReceiverDashboardData(
  userId: string,
  organizationId?: string | null
): Promise<ReceiverDashboardData> {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }

  const [requestsRes, savedRes, notifRes, unreadRes, activityRes, charityRes] =
    await Promise.all([
      supabase
        .from('donation_requests')
        .select('*')
        .eq('requester_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('saved_items')
        .select('donation_id', { count: 'exact', head: true })
        .eq('user_id', userId),
      supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(5),
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('is_read', false),
      supabase
        .from('activity_logs')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(5),
      organizationId
        ? supabase
            .from('charity_donations')
            .select('amount')
            .eq('organization_id', organizationId)
            .eq('status', 'succeeded')
        : Promise.resolve({ data: [], error: null }),
    ]);

  if (requestsRes.error) throw new Error(requestsRes.error.message);
  if (savedRes.error) throw new Error(savedRes.error.message);
  if (notifRes.error) throw new Error(notifRes.error.message);
  if (activityRes.error) throw new Error(activityRes.error.message);
  if (charityRes.error) throw new Error(charityRes.error.message);

  const requests = requestsRes.data ?? [];
  const charityReceivedTotal = (charityRes.data ?? []).reduce(
    (sum, row) => sum + Number(row.amount ?? 0),
    0
  );

  return {
    stats: {
      totalRequests: requests.length,
      pendingRequests: requests.filter((r) => r.status === 'pending').length,
      acceptedPickups: requests.filter(
        (r) => r.status === 'accepted' || r.status === 'ready_for_pickup'
      ).length,
      collectedPickups: requests.filter((r) => r.status === 'collected').length,
      savedItemsCount: savedRes.count ?? 0,
      charityReceivedTotal,
    },
    recentRequests: requests.slice(0, 5),
    unreadNotifications: unreadRes.count ?? 0,
    notifications: notifRes.data ?? [],
    activities: activityRes.data ?? [],
  };
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateShort(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatActionLabel(actionType: string): string {
  return actionType
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

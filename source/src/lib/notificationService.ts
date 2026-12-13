import { supabase } from '@/lib/supabase';
import { isFoodCategory } from '@/lib/validation/donationSchemas';
import type {
  DonationCategory,
  NotificationCategory,
  NotificationPreferencesRow,
  NotificationRow,
  UserRole,
} from '@/types/database';

function requireSupabase() {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }
  return supabase;
}

export const DEFAULT_NOTIFICATION_PREFS: Omit<
  NotificationPreferencesRow,
  'user_id' | 'created_at' | 'updated_at'
> = {
  donations_enabled: true,
  requests_enabled: true,
  pickup_enabled: true,
  organization_enabled: true,
  wallet_enabled: true,
  security_enabled: true,
  email_digest: false,
};

export function inferNotificationCategory(item: Pick<NotificationRow, 'type' | 'category'>): NotificationCategory {
  if (item.category) return item.category;
  const t = item.type.toLowerCase();
  if (
    t === 'nearby_donation_match' ||
    t.startsWith('donation_')
  ) {
    return 'donations';
  }
  if (t.startsWith('request_')) {
    return 'requests';
  }
  if (t === 'pickup_ready' || t === 'qr_collected' || t.startsWith('collection_')) {
    return 'pickup';
  }
  if (t.startsWith('verification_')) {
    return 'organization';
  }
  if (
    t === 'wallet_credited' ||
    t === 'payout_updated' ||
    t === 'withdrawal_requested' ||
    t.startsWith('non_food_payment_')
  ) {
    return 'wallet';
  }
  return 'security';
}

/**
 * Mirrors the database Food Always Free rule on the client:
 * Food, Bakery, and Packaged Food listings must never emit or display payment/wallet alerts.
 */
export function isBlockedFoodPaymentNotification(
  item: Pick<NotificationRow, 'type' | 'category' | 'data'>,
): boolean {
  const category = inferNotificationCategory(item);
  if (category !== 'wallet') return false;
  const foodCat = item.data?.category as DonationCategory | undefined;
  const pricing = item.data?.pricing_type as string | undefined;
  if (foodCat && isFoodCategory(foodCat)) return true;
  if (pricing === 'free') return true;
  return false;
}

export function dedupeNotifications(items: NotificationRow[]): NotificationRow[] {
  const seenIds = new Set<string>();
  const seenDedupKeys = new Set<string>();
  const result: NotificationRow[] = [];

  for (const item of items) {
    if (seenIds.has(item.id)) continue;
    if (item.dedup_key && seenDedupKeys.has(item.dedup_key)) continue;
    if (isBlockedFoodPaymentNotification(item)) continue;

    seenIds.add(item.id);
    if (item.dedup_key) seenDedupKeys.add(item.dedup_key);
    result.push({
      ...item,
      category: inferNotificationCategory(item),
    });
  }
  return result;
}

export function resolveNotificationRoute(
  item: Pick<NotificationRow, 'type' | 'category' | 'action_url' | 'data'>,
  role?: UserRole,
): string {
  if (item.action_url && item.action_url.startsWith('/')) {
    return item.action_url;
  }
  const t = item.type.toLowerCase();
  const donationId = typeof item.data?.donation_id === 'string' ? item.data.donation_id : null;

  if (t === 'nearby_donation_match' && donationId) {
    return `/discover/${donationId}`;
  }
  if (t.startsWith('donation_')) {
    return role === 'receiver' ? '/requests' : '/donations';
  }
  if (t === 'request_received' || t === 'request_cancelled') {
    return '/requests/incoming';
  }
  if (t === 'request_accepted' || t === 'request_rejected') {
    return '/requests';
  }
  if (t === 'pickup_ready') {
    return role === 'receiver' ? '/pickup/scan' : '/requests/incoming';
  }
  if (t === 'qr_collected' || t.startsWith('collection_')) {
    return '/collections';
  }
  if (t === 'verification_submitted_admin') {
    return '/admin';
  }
  if (t.startsWith('verification_')) {
    return role === 'admin' ? '/admin' : '/organization/status';
  }
  if (t === 'withdrawal_requested' || t === 'payout_updated') {
    return role === 'admin' ? '/admin' : '/wallet/withdraw';
  }
  if (inferNotificationCategory(item) === 'wallet') {
    return '/wallet';
  }
  return '/settings';
}

export async function fetchUserNotifications(params: {
  userId: string;
  unreadOnly?: boolean;
  category?: 'all' | NotificationCategory;
  limit?: number;
}): Promise<{ items: NotificationRow[]; unreadCount: number }> {
  const client = requireSupabase();
  let query = client
    .from('notifications')
    .select('*')
    .eq('user_id', params.userId);

  if (params.unreadOnly) {
    query = query.eq('is_read', false);
  }
  if (params.category && params.category !== 'all') {
    query = query.eq('category', params.category);
  }

  const [listRes, countRes] = await Promise.all([
    query.order('created_at', { ascending: false }).limit(params.limit ?? 50),
    client
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', params.userId)
      .eq('is_read', false),
  ]);

  if (listRes.error) throw new Error(listRes.error.message);
  if (countRes.error) throw new Error(countRes.error.message);

  return {
    items: dedupeNotifications(listRes.data ?? []),
    unreadCount: countRes.count ?? 0,
  };
}

export async function markNotificationRead(
  notificationId: string,
): Promise<NotificationRow> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('mark_notification_read', {
    p_notification_id: notificationId,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Could not mark notification as read.');
  return data;
}

export async function markAllNotificationsRead(): Promise<number> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('mark_all_notifications_read');
  if (error) throw new Error(error.message);
  return typeof data === 'number' ? data : 0;
}

export async function fetchNotificationPreferences(): Promise<NotificationPreferencesRow> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_my_notification_preferences');
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Unable to load notification preferences.');
  return data;
}

export async function saveNotificationPreferences(input: {
  donations_enabled: boolean;
  requests_enabled: boolean;
  pickup_enabled: boolean;
  organization_enabled: boolean;
  wallet_enabled: boolean;
  email_digest?: boolean;
}): Promise<NotificationPreferencesRow> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('upsert_notification_preferences', {
    p_donations_enabled: input.donations_enabled,
    p_requests_enabled: input.requests_enabled,
    p_pickup_enabled: input.pickup_enabled,
    p_organization_enabled: input.organization_enabled,
    p_wallet_enabled: input.wallet_enabled,
    p_email_digest: Boolean(input.email_digest),
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Could not update notification preferences.');
  return data;
}

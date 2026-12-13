import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { NotificationProvider } from '@/contexts/NotificationContext';
import {
  dedupeNotifications,
  inferNotificationCategory,
  isBlockedFoodPaymentNotification,
  resolveNotificationRoute,
} from '@/lib/notificationService';
import { NotificationsPage } from '@/pages/app/NotificationsPage';
import { SettingsPage } from '@/pages/app/SettingsPage';
import type { NotificationPreferencesRow, NotificationRow } from '@/types/database';

const mockUseAuth = vi.fn();
const mockFetchUserNotifications = vi.fn();
const mockMarkNotificationRead = vi.fn();
const mockMarkAllNotificationsRead = vi.fn();
const mockFetchNotificationPreferences = vi.fn();
const mockSaveNotificationPreferences = vi.fn();
const mockRemoveChannel = vi.fn();

let realtimeInsertCallback: ((payload: { eventType: string; new: NotificationRow }) => void) | null = null;
const mockUnsubscribeChannel = {
  on: vi.fn().mockImplementation((_evt, _filter, cb) => {
    realtimeInsertCallback = cb;
    return mockUnsubscribeChannel;
  }),
  subscribe: vi.fn().mockImplementation((statusCb) => {
    statusCb?.('SUBSCRIBED');
    return mockUnsubscribeChannel;
  }),
};

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    channel: () => mockUnsubscribeChannel,
    removeChannel: (...args: unknown[]) => mockRemoveChannel(...args),
  },
}));

vi.mock('@/lib/notificationService', async () => {
  const actual = await vi.importActual<typeof import('@/lib/notificationService')>(
    '@/lib/notificationService',
  );
  return {
    ...actual,
    fetchUserNotifications: (...args: unknown[]) =>
      mockFetchUserNotifications(...args),
    markNotificationRead: (...args: unknown[]) =>
      mockMarkNotificationRead(...args),
    markAllNotificationsRead: (...args: unknown[]) =>
      mockMarkAllNotificationsRead(...args),
    fetchNotificationPreferences: (...args: unknown[]) =>
      mockFetchNotificationPreferences(...args),
    saveNotificationPreferences: (...args: unknown[]) =>
      mockSaveNotificationPreferences(...args),
  };
});

const nowIso = new Date().toISOString();

const sampleNotifications: NotificationRow[] = [
  {
    id: 'notif-1',
    user_id: 'rec-1',
    type: 'nearby_donation_match',
    category: 'donations',
    title: 'New Surplus Within 15 km: Fresh Meals',
    body: '30 Packets available in Coimbatore (1.4 km away).',
    data: { donation_id: 'don-123' },
    is_read: false,
    read_at: null,
    action_url: '/discover/don-123',
    dedup_key: 'match-don-123-org-1',
    created_at: nowIso,
  },
  {
    id: 'notif-2',
    user_id: 'rec-1',
    type: 'pickup_ready',
    category: 'pickup',
    title: 'Pickup Ready: Scan QR Required',
    body: 'Donor marked items ready for handover.',
    data: { request_id: 'req-9' },
    is_read: false,
    read_at: null,
    action_url: '/pickup/scan',
    dedup_key: 'pickup-ready-req-9',
    created_at: nowIso,
  },
  {
    id: 'notif-3',
    user_id: 'rec-1',
    type: 'verification_approved',
    category: 'organization',
    title: 'Organization Verified',
    body: 'Shelter Home is now verified.',
    data: { organization_id: 'org-1' },
    is_read: true,
    read_at: nowIso,
    action_url: '/organization/status',
    dedup_key: 'org-app-1',
    created_at: nowIso,
  },
];

const defaultPrefsRow: NotificationPreferencesRow = {
  user_id: 'user-1',
  donations_enabled: true,
  requests_enabled: true,
  pickup_enabled: true,
  organization_enabled: true,
  wallet_enabled: true,
  security_enabled: true,
  email_digest: false,
  updated_at: nowIso,
};

describe('Stage 10 — Notifications & Communication', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    realtimeInsertCallback = null;
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('maps event types to categories & role-specific routes and enforces Food Always Free on wallet notifications', () => {
    expect(inferNotificationCategory({ type: 'nearby_donation_match' })).toBe('donations');
    expect(inferNotificationCategory({ type: 'request_cancelled' })).toBe('requests');
    expect(inferNotificationCategory({ type: 'qr_collected' })).toBe('pickup');
    expect(inferNotificationCategory({ type: 'verification_submitted' })).toBe('organization');
    expect(inferNotificationCategory({ type: 'non_food_payment_refunded' })).toBe('wallet');
    expect(inferNotificationCategory({ type: 'security_role_changed' })).toBe('security');

    expect(
      resolveNotificationRoute({ type: 'pickup_ready' }, 'receiver'),
    ).toBe('/pickup/scan');
    expect(
      resolveNotificationRoute({ type: 'pickup_ready' }, 'donor'),
    ).toBe('/requests/incoming');
    expect(
      resolveNotificationRoute({ type: 'verification_submitted_admin' }, 'admin'),
    ).toBe('/admin');

    expect(
      isBlockedFoodPaymentNotification({
        type: 'non_food_payment_succeeded',
        category: 'wallet',
        data: { category: 'food' },
      }),
    ).toBe(true);
    expect(
      isBlockedFoodPaymentNotification({
        type: 'wallet_credited',
        category: 'wallet',
        data: { category: 'bakery' },
      }),
    ).toBe(true);
    expect(
      isBlockedFoodPaymentNotification({
        type: 'wallet_credited',
        category: 'wallet',
        data: { category: 'electronics', pricing_type: 'low_price' },
      }),
    ).toBe(false);
  });

  it('deduplicates notifications by id and dedup_key and strips blocked food wallet alerts', () => {
    const foodWalletAlert: NotificationRow = {
      id: 'notif-bad-food',
      user_id: 'donor-1',
      type: 'wallet_credited',
      category: 'wallet',
      title: 'Blocked Food Payment',
      body: 'Should never show',
      data: { category: 'packaged_food' },
      is_read: false,
      created_at: nowIso,
    };

    const dupByDedupKey: NotificationRow = {
      ...sampleNotifications[0],
      id: 'notif-1-duplicate',
    };

    const result = dedupeNotifications([
      sampleNotifications[0],
      dupByDedupKey,
      sampleNotifications[0],
      foodWalletAlert,
      sampleNotifications[1],
    ]);

    expect(result.map((n) => n.id)).toEqual(['notif-1', 'notif-2']);
  });

  it('scopes notifications to the authenticated user, syncs unread count in Bell, marks single & all read, and navigates on click', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'rec-1' },
      profile: { id: 'rec-1', role: 'receiver', full_name: 'Revathi S' },
    });
    mockFetchUserNotifications.mockResolvedValue({
      items: sampleNotifications,
      unreadCount: 2,
    });
    mockMarkNotificationRead.mockImplementation(async (id: string) => ({
      ...sampleNotifications[0],
      id,
      is_read: true,
      read_at: nowIso,
    }));
    mockMarkAllNotificationsRead.mockResolvedValue(1);

    render(
      <MemoryRouter initialEntries={['/notifications']}>
        <NotificationProvider>
          <NotificationBell />
          <Routes>
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/discover/:id" element={<div>Discovered Listing Page</div>} />
          </Routes>
        </NotificationProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(mockFetchUserNotifications).toHaveBeenCalledWith({
        userId: 'rec-1',
        limit: 50,
      });
    });

    expect(screen.getByTestId('notification-unread-badge')).toHaveTextContent('2');
    expect(screen.getByText('All (3)')).toBeInTheDocument();
    expect(screen.getByText('Unread (2)')).toBeInTheDocument();

    // Filter Unread
    fireEvent.click(screen.getByRole('button', { name: /unread \(2\)/i }));
    expect(screen.queryByText('Organization Verified')).not.toBeInTheDocument();

    // Mark single item read via button
    const markReadBtns = screen.getAllByRole('button', { name: /mark read/i });
    fireEvent.click(markReadBtns[0]);
    await waitFor(() => {
      expect(mockMarkNotificationRead).toHaveBeenCalledWith('notif-1');
    });
    expect(screen.getByTestId('notification-unread-badge')).toHaveTextContent('1');

    // Mark all read
    fireEvent.click(screen.getByRole('button', { name: /mark all read/i }));
    await waitFor(() => {
      expect(mockMarkAllNotificationsRead).toHaveBeenCalled();
    });
    expect(screen.queryByTestId('notification-unread-badge')).not.toBeInTheDocument();

    // Switch back to All and click item to navigate
    fireEvent.click(screen.getByRole('button', { name: /all \(3\)/i }));
    fireEvent.click(screen.getByText('New Surplus Within 15 km: Fresh Meals'));
    expect(await screen.findByText('Discovered Listing Page')).toBeInTheDocument();
  });

  it('receives real-time INSERT events without duplicates, handles offline mode, and cleans up subscriptions on unmount', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'donor-1' },
      profile: { id: 'donor-1', role: 'donor' },
    });
    mockFetchUserNotifications.mockResolvedValue({
      items: [],
      unreadCount: 0,
    });

    const { unmount } = render(
      <MemoryRouter>
        <NotificationProvider>
          <NotificationsPage />
        </NotificationProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('No notifications in this filter')).toBeInTheDocument();
    expect(screen.getByText('Live Sync')).toBeInTheDocument();

    const liveAlert: NotificationRow = {
      id: 'live-1',
      user_id: 'donor-1',
      type: 'request_received',
      category: 'requests',
      title: 'New Receiver Request',
      body: 'Shelter Home requested 10 Packets.',
      data: { donation_id: 'don-1' },
      is_read: false,
      created_at: nowIso,
    };

    act(() => {
      realtimeInsertCallback?.({ eventType: 'INSERT', new: liveAlert });
      realtimeInsertCallback?.({ eventType: 'INSERT', new: liveAlert });
    });

    expect(await screen.findByText('New Receiver Request')).toBeInTheDocument();
    expect(screen.getByText('1 Unread')).toBeInTheDocument();

    // Simulate offline event
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(await screen.findByText('Offline')).toBeInTheDocument();

    unmount();
    expect(mockRemoveChannel).toHaveBeenCalledWith(mockUnsubscribeChannel);
  });

  it('shows error state with retry button when fetching notifications fails', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'donor-1' },
      profile: { id: 'donor-1', role: 'donor' },
    });
    mockFetchUserNotifications
      .mockRejectedValueOnce(new Error('Notifications RLS unreachable'))
      .mockResolvedValueOnce({ items: [], unreadCount: 0 });

    render(
      <MemoryRouter>
        <NotificationProvider>
          <NotificationsPage />
        </NotificationProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Notifications RLS unreachable',
    );
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('No notifications in this filter')).toBeInTheDocument();
  });

  it('persists optional notification preferences on SettingsPage while keeping Security Alerts locked ON', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'user-1' },
      profile: {
        id: 'user-1',
        role: 'donor',
        notification_preferences: {
          nearby_matches: true,
          request_updates: true,
          expiry_alerts: true,
          wallet_updates: true,
          email_digest: false,
        },
      },
      updatePassword: vi.fn().mockResolvedValue({ error: null }),
    });
    mockFetchNotificationPreferences.mockResolvedValue(defaultPrefsRow);
    mockSaveNotificationPreferences.mockResolvedValue({
      ...defaultPrefsRow,
      wallet_enabled: false,
    });

    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>,
    );

    const securityCheckbox = await screen.findByLabelText(
      /security alerts \(always enabled\)/i,
    );
    expect(securityCheckbox).toBeChecked();
    expect(securityCheckbox).toBeDisabled();

    const walletToggle = screen.getByLabelText(/non-food sales wallet & payouts/i);
    fireEvent.click(walletToggle);

    fireEvent.click(screen.getByRole('button', { name: /save preferences/i }));

    await waitFor(() => {
      expect(mockSaveNotificationPreferences).toHaveBeenCalledWith({
        donations_enabled: true,
        requests_enabled: true,
        pickup_enabled: true,
        organization_enabled: true,
        wallet_enabled: false,
        email_digest: false,
      });
    });

    expect(
      await screen.findByText(/Notification preferences saved to Supabase/i),
    ).toBeInTheDocument();
  });
});

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
  dedupeNotifications,
  fetchUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/lib/notificationService';
import { supabase } from '@/lib/supabase';
import type { NotificationRow } from '@/types/database';

const POLL_INTERVAL_MS = 30000;

export interface NotificationContextValue {
  notifications: NotificationRow[];
  unreadCount: number;
  loading: boolean;
  error: string | null;
  isOffline: boolean;
  realtimeActive: boolean;
  refresh: () => Promise<void>;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

const fallbackValue: NotificationContextValue = {
  notifications: [],
  unreadCount: 0,
  loading: false,
  error: null,
  isOffline: false,
  realtimeActive: false,
  refresh: async () => {},
  markAsRead: async () => {},
  markAllAsRead: async () => {},
};

const NotificationContext = createContext<NotificationContextValue | null>(null);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [realtimeActive, setRealtimeActive] = useState(false);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  const refresh = useCallback(async () => {
    if (!user?.id) {
      setNotifications([]);
      setUnreadCount(0);
      setLoading(false);
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOffline(true);
      setLoading(false);
      return;
    }

    setError(null);
    try {
      const res = await fetchUserNotifications({ userId: user.id, limit: 50 });
      setNotifications(res.items);
      setUnreadCount(res.unreadCount);
      setIsOffline(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to fetch notifications.',
      );
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      void refresh();
    };
    const handleOffline = () => {
      setIsOffline(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refresh]);

  useEffect(() => {
    void refresh();

    if (!user?.id) return;

    const timer = window.setInterval(() => {
      void refresh();
    }, POLL_INTERVAL_MS);

    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;

    if (supabase && typeof supabase.channel === 'function') {
      channel = supabase
        .channel(`notifications-user-${user.id}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${user.id}`,
          },
          (payload) => {
            if (payload.eventType === 'INSERT' && payload.new) {
              const incoming = payload.new as NotificationRow;
              setNotifications((prev) => {
                const next = dedupeNotifications([incoming, ...prev]);
                setUnreadCount(next.filter((n) => !n.is_read).length);
                return next;
              });
            } else if (payload.eventType === 'UPDATE' && payload.new) {
              const updated = payload.new as NotificationRow;
              setNotifications((prev) => {
                const next = prev.map((n) => (n.id === updated.id ? updated : n));
                setUnreadCount(next.filter((n) => !n.is_read).length);
                return next;
              });
            }
          },
        )
        .subscribe((status) => {
          setRealtimeActive(status === 'SUBSCRIBED');
        });
    }

    return () => {
      window.clearInterval(timer);
      setRealtimeActive(false);
      if (channel && supabase && typeof supabase.removeChannel === 'function') {
        void supabase.removeChannel(channel);
      }
    };
  }, [refresh, user?.id]);

  const markAsRead = useCallback(async (notificationId: string) => {
    const updated = await markNotificationRead(notificationId);
    setNotifications((prev) => {
      const next = prev.map((n) =>
        n.id === notificationId
          ? { ...n, is_read: true, read_at: updated.read_at ?? new Date().toISOString() }
          : n,
      );
      setUnreadCount(next.filter((n) => !n.is_read).length);
      return next;
    });
  }, []);

  const markAllAsRead = useCallback(async () => {
    await markAllNotificationsRead();
    const now = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((n) => (n.is_read ? n : { ...n, is_read: true, read_at: now })),
    );
    setUnreadCount(0);
  }, []);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        error,
        isOffline,
        realtimeActive,
        refresh,
        markAsRead,
        markAllAsRead,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export function useNotifications(): NotificationContextValue {
  return useContext(NotificationContext) ?? fallbackValue;
}

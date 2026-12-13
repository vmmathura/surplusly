import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  CheckCheck,
  Loader2,
  Radio,
  Settings,
  WifiOff,
} from 'lucide-react';
import { getCategoryIcon } from '@/components/notifications/NotificationBell';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/contexts/AuthContext';
import { useNotifications } from '@/contexts/NotificationContext';
import { formatDateShort } from '@/lib/dashboardService';
import {
  inferNotificationCategory,
  resolveNotificationRoute,
} from '@/lib/notificationService';
import type { NotificationCategory, NotificationRow } from '@/types/database';

const CATEGORY_LABELS: Record<'all' | NotificationCategory, string> = {
  all: 'All Categories',
  donations: 'Donations',
  requests: 'Requests',
  pickup: 'Pickup & QR',
  organization: 'Organization',
  wallet: 'Wallet & Escrow',
  security: 'Security',
};

export const NotificationsPage: React.FC = () => {
  const { profile } = useAuth();
  const {
    notifications,
    unreadCount,
    loading,
    error,
    isOffline,
    realtimeActive,
    refresh,
    markAsRead,
    markAllAsRead,
  } = useNotifications();
  const navigate = useNavigate();

  const [readFilter, setReadFilter] = useState<'all' | 'unread'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | NotificationCategory>('all');
  const [markingAll, setMarkingAll] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      const cat = inferNotificationCategory(n);
      const matchesRead = readFilter === 'all' || !n.is_read;
      const matchesCat = categoryFilter === 'all' || cat === categoryFilter;
      return matchesRead && matchesCat;
    });
  }, [categoryFilter, notifications, readFilter]);

  const handleOpenNotification = async (item: NotificationRow) => {
    setActionError(null);
    if (!item.is_read) {
      try {
        await markAsRead(item.id);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Unable to mark as read.');
      }
    }
    navigate(resolveNotificationRoute(item, profile?.role));
  };

  const handleMarkSingleRead = async (
    e: React.MouseEvent,
    notificationId: string,
  ) => {
    e.stopPropagation();
    setActionError(null);
    try {
      await markAsRead(notificationId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to mark as read.');
    }
  };

  const handleMarkAllRead = async () => {
    setActionError(null);
    setMarkingAll(true);
    try {
      await markAllAsRead();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to mark all as read.');
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card variant="mint" padding="lg">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Bell className="h-5 w-5 text-brand-blue" />
              <Badge variant="navy">{unreadCount} Unread</Badge>
              {isOffline ? (
                <Badge variant="amber" icon={<WifiOff className="h-3 w-3" />}>
                  Offline
                </Badge>
              ) : realtimeActive ? (
                <Badge variant="mint" icon={<Radio className="h-3 w-3" />}>
                  Live Sync
                </Badge>
              ) : (
                <Badge variant="blue">Auto-Refresh Active</Badge>
              )}
            </div>
            <h1 className="mt-2.5 text-2xl font-extrabold text-brand-navy">
              Notifications &amp; Alerts
            </h1>
            <p className="mt-1 text-xs text-muted">
              Real-time updates for 15 km nearby matches, requests, pickup QR handovers, organization verification, non-food wallet activity, and account security.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {unreadCount > 0 && (
              <Button
                variant="primary"
                size="sm"
                disabled={markingAll}
                leftIcon={<CheckCheck className="h-4 w-4" />}
                onClick={() => void handleMarkAllRead()}
              >
                {markingAll ? 'Updating...' : 'Mark All Read'}
              </Button>
            )}
            <Link
              to="/settings"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border-subtle bg-white px-4 text-xs font-semibold text-brand-navy hover:bg-surface-canvas"
            >
              <Settings className="h-3.5 w-3.5" />
              Preferences
            </Link>
          </div>
        </div>
      </Card>

      {/* Filters */}
      <Card padding="md" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setReadFilter('all')}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                readFilter === 'all'
                  ? 'bg-brand-cerulean text-white'
                  : 'border border-border-subtle bg-white text-brand-navy hover:bg-surface-canvas'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setReadFilter('unread')}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                readFilter === 'unread'
                  ? 'bg-brand-cerulean text-white'
                  : 'border border-border-subtle bg-white text-brand-navy hover:bg-surface-canvas'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          <select
            aria-label="Filter notification category"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as 'all' | NotificationCategory)
            }
            className="h-10 rounded-xl border border-border-subtle bg-white px-3 text-xs font-semibold text-brand-navy"
          >
            {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {(error || actionError) && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-700"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {actionError || error}
          </span>
          <Button variant="outline" size="sm" onClick={() => void refresh()}>
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <Card padding="lg">
          <div className="flex items-center gap-2 text-xs text-muted">
            <Loader2 className="h-4 w-4 animate-spin text-brand-blue" />
            Loading your notifications...
          </div>
        </Card>
      ) : filtered.length === 0 ? (
        <Card padding="lg" className="text-center">
          <Bell className="mx-auto h-10 w-10 text-muted" />
          <p className="mt-2 text-sm font-bold text-brand-navy">
            {readFilter === 'unread'
              ? 'No unread notifications'
              : 'No notifications in this filter'}
          </p>
          <p className="mt-1 text-xs text-muted">
            In-app alerts appear here automatically as activity occurs on your account.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const category = inferNotificationCategory(item);
            return (
              <Card
                key={item.id}
                padding="md"
                className={`transition-colors ${
                  item.is_read
                    ? 'bg-white hover:bg-surface-canvas'
                    : 'border-brand-blue/30 bg-brand-blue-soft/35 hover:bg-brand-blue-soft/60'
                }`}
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <button
                    type="button"
                    onClick={() => void handleOpenNotification(item)}
                    className="flex flex-1 items-start gap-3 text-left"
                  >
                    <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white shadow-sm">
                      {getCategoryIcon(category)}
                    </span>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2
                          className={`text-sm ${
                            item.is_read
                              ? 'font-bold text-brand-navy'
                              : 'font-extrabold text-brand-navy'
                          }`}
                        >
                          {item.title}
                        </h2>
                        <Badge variant={item.is_read ? 'neutral' : 'blue'}>
                          {CATEGORY_LABELS[category]}
                        </Badge>
                        {!item.is_read && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-blue">
                            <span className="h-2 w-2 rounded-full bg-brand-cerulean" />
                            Unread
                          </span>
                        )}
                      </div>
                      <p className="text-xs leading-relaxed text-muted">{item.body}</p>
                      <p className="text-[11px] text-muted">
                        {formatDateShort(item.created_at)}
                        {item.read_at ? ` · Read ${formatDateShort(item.read_at)}` : ''}
                      </p>
                    </div>
                  </button>

                  {!item.is_read && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="shrink-0"
                      onClick={(e) => void handleMarkSingleRead(e, item.id)}
                    >
                      Mark Read
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

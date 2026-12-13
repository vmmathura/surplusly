import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  CheckCheck,
  ClipboardList,
  HandHeart,
  QrCode,
  ShieldAlert,
  Wallet,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useNotifications } from '@/contexts/NotificationContext';
import { formatDateShort } from '@/lib/dashboardService';
import {
  inferNotificationCategory,
  resolveNotificationRoute,
} from '@/lib/notificationService';
import type { NotificationCategory, NotificationRow } from '@/types/database';

export function getCategoryIcon(category: NotificationCategory) {
  switch (category) {
    case 'donations':
      return <HandHeart className="h-4 w-4 text-brand-teal" />;
    case 'requests':
      return <ClipboardList className="h-4 w-4 text-brand-blue" />;
    case 'pickup':
      return <QrCode className="h-4 w-4 text-brand-teal" />;
    case 'organization':
      return <Building2 className="h-4 w-4 text-brand-blue" />;
    case 'wallet':
      return <Wallet className="h-4 w-4 text-brand-cerulean" />;
    case 'security':
    default:
      return <ShieldAlert className="h-4 w-4 text-amber-600" />;
  }
}

export const NotificationBell: React.FC = () => {
  const { profile } = useAuth();
  const {
    notifications,
    unreadCount,
    isOffline,
    error,
    markAsRead,
    markAllAsRead,
  } = useNotifications();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleNotificationClick = async (item: NotificationRow) => {
    if (!item.is_read) {
      try {
        await markAsRead(item.id);
      } catch {
        // Still allow navigation
      }
    }
    setOpen(false);
    navigate(resolveNotificationRoute(item, profile?.role));
  };

  const recentItems = notifications.slice(0, 6);

  return (
    <div className="relative" ref={popoverRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Open notifications"
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-border-subtle bg-white text-brand-navy transition-colors hover:bg-surface-canvas"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-badge"
            className="absolute -top-1 -right-1 flex min-w-[18px] items-center justify-center rounded-full bg-brand-cerulean px-1 text-[10px] font-extrabold text-white shadow-sm"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Recent notifications"
          className="absolute right-0 mt-2 w-[320px] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-border-subtle bg-white p-3 shadow-card-hover sm:w-[360px]"
        >
          <div className="flex items-center justify-between border-b border-border-subtle pb-2.5">
            <div>
              <p className="text-sm font-extrabold text-brand-navy">Notifications</p>
              <p className="text-[11px] text-muted">
                {unreadCount > 0 ? `${unreadCount} unread alert(s)` : 'All caught up'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllAsRead()}
                className="inline-flex items-center gap-1 rounded-full bg-brand-blue-soft px-2.5 py-1 text-[11px] font-bold text-brand-blue hover:bg-brand-blue/15"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          {isOffline && (
            <div className="mt-2 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              <span>Offline — showing cached alerts.</span>
            </div>
          )}

          {error && (
            <div className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
              {error}
            </div>
          )}

          <div className="mt-2 max-h-80 space-y-1.5 overflow-y-auto">
            {recentItems.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted">
                No notifications yet. Activity alerts will appear here.
              </div>
            ) : (
              recentItems.map((item) => {
                const category = inferNotificationCategory(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleNotificationClick(item)}
                    className={`flex w-full items-start gap-2.5 rounded-xl p-2.5 text-left transition-colors ${
                      item.is_read
                        ? 'bg-white hover:bg-surface-canvas'
                        : 'bg-brand-blue-soft/45 hover:bg-brand-blue-soft/75'
                    }`}
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm">
                      {getCategoryIcon(category)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`truncate text-xs ${
                            item.is_read
                              ? 'font-semibold text-brand-navy'
                              : 'font-extrabold text-brand-navy'
                          }`}
                        >
                          {item.title}
                        </p>
                        {!item.is_read && (
                          <span
                            aria-label="Unread"
                            className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand-cerulean"
                          />
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-muted">
                        {item.body}
                      </p>
                      <p className="mt-1 text-[10px] text-muted">
                        {formatDateShort(item.created_at)}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="mt-2 border-t border-border-subtle pt-2.5 text-center">
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="inline-flex w-full items-center justify-center rounded-xl py-1.5 text-xs font-bold text-brand-blue hover:bg-brand-blue-soft/50"
            >
              View All Notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};

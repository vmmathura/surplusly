import React from 'react';
import { Link } from 'react-router-dom';
import { Bell, Clock, MapPin, Settings, User as UserIcon } from 'lucide-react';
import { SurpluslyLogo } from '@/components/brand/SurpluslyLogo';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { formatActionLabel, formatDateShort } from '@/lib/dashboardService';
import type { ActivityLogRow, NotificationRow, Profile } from '@/types/database';

interface ProfileSummaryBannerProps {
  profile: Profile;
  emailConfirmed: boolean;
  roleBadgeText: string;
  roleBadgeVariant: 'blue' | 'mint' | 'navy';
  subtitle: string;
  extraBadges?: React.ReactNode;
}

export const ProfileSummaryBanner: React.FC<ProfileSummaryBannerProps> = ({
  profile,
  emailConfirmed,
  roleBadgeText,
  roleBadgeVariant,
  subtitle,
  extraBadges,
}) => {
  return (
    <Card variant="mint" padding="lg">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <SurpluslyLogo size="sm" className="mr-1 rounded-xl border border-border-subtle bg-[#F2F7FA] p-1" />
            <Badge variant={roleBadgeVariant}>{roleBadgeText}</Badge>
            <Badge variant={emailConfirmed ? 'mint' : 'amber'}>
              {emailConfirmed ? 'Email Verified' : 'Email Pending'}
            </Badge>
            <Badge variant={profile.phone_verified ? 'mint' : 'neutral'}>
              {profile.phone_verified ? 'Mobile Verified' : 'Mobile Unverified'}
            </Badge>
            {extraBadges}
          </div>
          <h1 className="mt-3 text-2xl font-extrabold text-brand-navy sm:text-3xl">
            Welcome, {profile.full_name || profile.email}
          </h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted sm:text-sm">
            <span>{subtitle}</span>
            <span>·</span>
            <span>
              Trust Score: <strong className="text-brand-navy">{profile.trust_score}/100</strong>
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-brand-teal" />
              {profile.default_city || 'City not set'}
            </span>
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <Link
            to="/profile"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-brand-cerulean px-4 text-xs font-semibold text-white shadow-cta hover:bg-brand-blue"
          >
            <UserIcon className="h-3.5 w-3.5" />
            Edit Profile
          </Link>
          <Link
            to="/settings"
            className="inline-flex h-10 items-center gap-2 rounded-full border border-border-subtle bg-white px-4 text-xs font-semibold text-brand-navy hover:bg-surface-canvas"
          >
            <Settings className="h-3.5 w-3.5" />
            Settings
          </Link>
        </div>
      </div>
    </Card>
  );
};

interface StatCardProps {
  label: string;
  value: string | number;
  helper: string;
  icon: React.ReactNode;
  iconClassName?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  helper,
  icon,
  iconClassName = 'bg-brand-blue-soft text-brand-blue',
}) => (
  <Card padding="md">
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-xs font-semibold text-muted">{label}</p>
        <p className="mt-2 text-2xl font-extrabold tracking-tight text-brand-navy">{value}</p>
        <p className="mt-1 text-[11px] text-muted">{helper}</p>
      </div>
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${iconClassName}`}>
        {icon}
      </span>
    </div>
  </Card>
);

export const NotificationsPanel: React.FC<{
  notifications: NotificationRow[];
  unreadCount: number;
  emptyText: string;
}> = ({ notifications, unreadCount, emptyText }) => (
  <Card padding="md" id="notifications-panel">
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <Bell className="h-4 w-4 text-brand-blue" />
        <h2 className="text-sm font-extrabold text-brand-navy">Recent Notifications</h2>
      </div>
      <Badge variant={unreadCount > 0 ? 'blue' : 'neutral'}>{unreadCount} Unread</Badge>
    </div>

    {notifications.length === 0 ? (
      <p className="mt-4 rounded-xl border border-dashed border-border-subtle bg-surface-subtle p-4 text-xs text-muted">
        {emptyText}
      </p>
    ) : (
      <ul className="mt-4 space-y-2.5">
        {notifications.map((item) => (
          <li
            key={item.id}
            className={`rounded-xl border p-3 text-xs ${
              item.is_read
                ? 'border-border-subtle bg-white'
                : 'border-brand-blue/25 bg-brand-blue-soft/40'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-brand-navy">{item.title}</p>
              <span className="shrink-0 text-[11px] text-muted">
                {formatDateShort(item.created_at)}
              </span>
            </div>
            <p className="mt-1 text-muted">{item.body}</p>
          </li>
        ))}
      </ul>
    )}
  </Card>
);

export const ActivityTimelinePanel: React.FC<{
  activities: ActivityLogRow[];
}> = ({ activities }) => (
  <Card padding="md" id="activity-panel">
    <div className="flex items-center gap-2">
      <Clock className="h-4 w-4 text-brand-teal" />
      <h2 className="text-sm font-extrabold text-brand-navy">Account Activity Timeline</h2>
    </div>

    {activities.length === 0 ? (
      <p className="mt-4 rounded-xl border border-dashed border-border-subtle bg-surface-subtle p-4 text-xs text-muted">
        No recorded activity events yet.
      </p>
    ) : (
      <ul className="mt-4 space-y-2.5">
        {activities.map((act) => (
          <li
            key={act.id}
            className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface-subtle px-3.5 py-2.5 text-xs"
          >
            <span className="font-semibold text-brand-navy">
              {formatActionLabel(act.action_type)}
            </span>
            <span className="shrink-0 text-[11px] text-muted">
              {formatDateShort(act.created_at)}
            </span>
          </li>
        ))}
      </ul>
    )}
  </Card>
);

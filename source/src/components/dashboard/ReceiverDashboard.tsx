import React from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  CheckCircle2,
  ClipboardList,
  Compass,
  HeartHandshake,
  PackageCheck,
  QrCode,
  Settings,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { VerificationGateNotice } from '@/components/organization/VerificationGateNotice';
import {
  ActivityTimelinePanel,
  NotificationsPanel,
  ProfileSummaryBanner,
  StatCard,
} from './DashboardShared';
import {
  formatDateShort,
  formatINR,
  type ReceiverDashboardData,
} from '@/lib/dashboardService';
import { isDualRoleUser, isOrganizationReceiver } from '@/lib/roleUtils';
import { getOrgStatusPresentation } from '@/lib/validation/organizationSchemas';
import type { OrganizationSummary, Profile } from '@/types/database';

interface ReceiverDashboardProps {
  profile: Profile;
  organization: OrganizationSummary | null;
  emailConfirmed: boolean;
  data: ReceiverDashboardData;
}

export const ReceiverDashboard: React.FC<ReceiverDashboardProps> = ({
  profile,
  organization,
  emailConfirmed,
  data,
}) => {
  const { stats, recentRequests, unreadNotifications, notifications, activities } = data;
  const orgReceiver = isOrganizationReceiver(profile, organization);
  const dualRole = isDualRoleUser(profile);
  const statusInfo = getOrgStatusPresentation(organization?.verification_status);

  return (
    <div className="space-y-6">
      <ProfileSummaryBanner
        profile={profile}
        emailConfirmed={emailConfirmed}
        roleBadgeText={orgReceiver ? 'Receiver Organization' : 'Individual Receiver'}
        roleBadgeVariant="mint"
        subtitle={`${profile.discovery_radius_km} km alert radius`}
        extraBadges={
          <div className="flex flex-wrap gap-1.5">
            {orgReceiver ? (
              <Badge variant={statusInfo.badgeVariant}>Org: {statusInfo.label}</Badge>
            ) : (
              <Badge variant="mint">Direct Request Enabled</Badge>
            )}
            {dualRole && <Badge variant="blue">Dual Role</Badge>}
          </div>
        }
      />

      {/* Organization Verification Gate Banner (Organization Receivers only) */}
      {orgReceiver && <VerificationGateNotice organization={organization} compact />}

      {/* Real Database Statistics Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Requests"
          value={stats.totalRequests}
          helper={`${stats.pendingRequests} pending donor review`}
          icon={<ClipboardList className="h-5 w-5" />}
          iconClassName="bg-brand-blue-soft text-brand-blue"
        />
        <StatCard
          label="Ready for Pickup"
          value={stats.acceptedPickups}
          helper="Accepted with one-time QR"
          icon={<QrCode className="h-5 w-5" />}
          iconClassName="bg-brand-mint-soft text-brand-teal"
        />
        <StatCard
          label="Collected Donations"
          value={stats.collectedPickups}
          helper={`${stats.savedItemsCount} saved listings`}
          icon={<PackageCheck className="h-5 w-5" />}
          iconClassName="bg-brand-mint-soft text-brand-teal"
        />
        <StatCard
          label="Charitable Support"
          value={formatINR(stats.charityReceivedTotal)}
          helper="Verified direct org funds"
          icon={<HeartHandshake className="h-5 w-5" />}
          iconClassName="bg-brand-blue-soft text-brand-cerulean"
        />
      </div>

      {/* Quick Actions */}
      <Card padding="md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-brand-navy">Receiver Quick Actions</h2>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
            <Bookmark className="h-3.5 w-3.5 text-brand-blue" />
            Saved Items: <strong className="text-brand-navy">{stats.savedItemsCount}</strong>
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            to="/discover"
            className="flex items-center gap-2.5 rounded-2xl border border-brand-teal/25 bg-brand-mint-soft/70 px-4 py-3 text-xs font-bold text-[#007B68] transition-colors hover:bg-brand-mint-soft"
          >
            <Compass className="h-4 w-4 text-brand-teal" />
            Browse 15 km Donations
          </Link>

          <Link
            to="/settings"
            className="flex items-center gap-2.5 rounded-2xl border border-border-subtle bg-surface-subtle px-4 py-3 text-xs font-bold text-brand-navy transition-colors hover:bg-brand-mint-soft/60"
          >
            <Settings className="h-4 w-4 text-brand-blue" />
            15 km Match Alert Settings
          </Link>

          <Link
            to="/requests"
            className="flex items-center gap-2.5 rounded-2xl border border-border-subtle bg-surface-subtle px-4 py-3 text-left text-xs font-bold text-brand-navy transition-colors hover:bg-brand-mint-soft/60"
          >
            <ClipboardList className="h-4 w-4 text-brand-teal" />
            Track Requests ({stats.totalRequests})
          </Link>

          <Link
            to="/pickup/scan"
            className="flex items-center gap-2.5 rounded-2xl border border-border-subtle bg-surface-subtle px-4 py-3 text-xs font-bold text-brand-navy transition-colors hover:bg-brand-mint-soft/60"
          >
            <QrCode className="h-4 w-4 text-brand-teal" />
            Scan Pickup QR
          </Link>
          <Link
            to="/collections"
            className="flex items-center gap-2.5 rounded-2xl border border-border-subtle bg-surface-subtle px-4 py-3 text-xs font-bold text-brand-navy transition-colors hover:bg-brand-blue-soft/60"
          >
            <PackageCheck className="h-4 w-4 text-brand-blue" />
            Collection History
          </Link>

          <Link
            to="/wallet"
            className="flex items-center gap-2.5 rounded-2xl border border-border-subtle bg-surface-subtle px-4 py-3 text-xs font-bold text-brand-navy transition-colors hover:bg-brand-mint-soft/60"
          >
            <HeartHandshake className="h-4 w-4 text-brand-teal" />
            Escrow Checkout &amp; Charity
          </Link>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted">
          <CheckCircle2 className="h-3.5 w-3.5 text-brand-teal" />
          <span>
            Verified organizations receive 15 km match alerts, request surplus items, and verify handover using one-time pickup QR passes.
          </span>
        </div>
      </Card>

      {/* Requests & Notifications */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card padding="md" id="receiver-requests-panel">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-brand-navy">Your Donation Requests</h2>
            <Badge variant="neutral">{stats.totalRequests} Total</Badge>
          </div>

          {recentRequests.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-border-subtle bg-surface-subtle p-5 text-center">
              <p className="text-xs font-semibold text-brand-navy">No requests submitted yet</p>
              <p className="mt-1 text-xs text-muted">
                Once your organization is verified, claimed food and item requests with pickup
                QR passes will appear here.
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {recentRequests.map((req) => (
                <li
                  key={req.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface-subtle p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-brand-navy">
                      Request #{req.id.slice(0, 8)}
                    </p>
                    <p className="mt-0.5 text-muted">
                      Qty: {req.requested_quantity} · Preferred: {req.preferred_pickup_time}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge
                      variant={
                        req.status === 'collected'
                          ? 'mint'
                          : req.status === 'accepted'
                            ? 'blue'
                            : req.status === 'pending'
                              ? 'amber'
                              : 'neutral'
                      }
                    >
                      {req.status}
                    </Badge>
                    <span className="text-[11px] text-muted">{formatDateShort(req.created_at)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <NotificationsPanel
          notifications={notifications}
          unreadCount={unreadNotifications}
          emptyText="No 15 km nearby match alerts yet. Verified organizations are notified automatically when nearby donations publish."
        />
      </div>

      <ActivityTimelinePanel activities={activities} />
    </div>
  );
};

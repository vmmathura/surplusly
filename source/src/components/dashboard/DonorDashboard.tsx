import React from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardList,
  HandHeart,
  HeartHandshake,
  MapPin,
  PackageCheck,
  PlusCircle,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import {
  ActivityTimelinePanel,
  NotificationsPanel,
  ProfileSummaryBanner,
  StatCard,
} from './DashboardShared';
import {
  CATEGORY_LABELS,
  formatDateShort,
  formatINR,
  type DonorDashboardData,
} from '@/lib/dashboardService';
import { isDualRoleUser } from '@/lib/roleUtils';
import type { Profile } from '@/types/database';

interface DonorDashboardProps {
  profile: Profile;
  emailConfirmed: boolean;
  data: DonorDashboardData;
}

export const DonorDashboard: React.FC<DonorDashboardProps> = ({
  profile,
  emailConfirmed,
  data,
}) => {
  const { stats, wallet, recentDonations, incomingRequests, unreadNotifications, notifications, activities } =
    data;

  return (
    <div className="space-y-6">
      <ProfileSummaryBanner
        profile={profile}
        emailConfirmed={emailConfirmed}
        roleBadgeText="Donor"
        roleBadgeVariant="blue"
        subtitle="Food, Bakery & Packaged Food always 100% free"
        extraBadges={
          isDualRoleUser(profile) ? (
            <Badge variant="mint">Dual Role Enabled</Badge>
          ) : undefined
        }
      />

      {/* Real Database Statistics Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active Listings"
          value={stats.activeListings}
          helper={`${stats.totalListings} total · ${stats.draftListings} drafts`}
          icon={<HandHeart className="h-5 w-5" />}
          iconClassName="bg-brand-blue-soft text-brand-blue"
        />
        <StatCard
          label="Incoming Requests"
          value={stats.pendingRequests}
          helper={`${stats.acceptedPickups} accepted awaiting QR`}
          icon={<ClipboardList className="h-5 w-5" />}
          iconClassName="bg-amber-50 text-amber-600"
        />
        <StatCard
          label="Completed Handovers"
          value={stats.collectedRequests}
          helper={`${stats.completedListings} completed listings`}
          icon={<PackageCheck className="h-5 w-5" />}
          iconClassName="bg-brand-mint-soft text-brand-teal"
        />
        <StatCard
          label="Non-Food Sales Wallet"
          value={formatINR(wallet.available_balance)}
          helper={`${formatINR(wallet.pending_escrow)} in escrow · Separate from charity`}
          icon={<Wallet className="h-5 w-5" />}
          iconClassName="bg-brand-blue-soft text-brand-cerulean"
        />
      </div>

      {/* Quick Actions & Capabilities */}
      <Card padding="md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-brand-navy">Quick Actions</h2>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
            <HeartHandshake className="h-3.5 w-3.5 text-brand-teal" />
            Charitable Money Donated: <strong className="text-brand-navy">{formatINR(stats.charityDonatedTotal)}</strong>
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            to="/donate/new"
            className="flex items-center gap-2.5 rounded-2xl border border-brand-cerulean/20 bg-brand-blue-soft/60 px-4 py-3 text-xs font-bold text-brand-blue transition-colors hover:bg-brand-blue-soft"
          >
            <PlusCircle className="h-4 w-4" />
            Create New Donation
          </Link>

          <Link
            to="/donations"
            className="flex items-center gap-2.5 rounded-2xl border border-border-subtle bg-surface-subtle px-4 py-3 text-xs font-bold text-brand-navy transition-colors hover:bg-brand-blue-soft/60"
          >
            <HandHeart className="h-4 w-4 text-brand-teal" />
            Manage My Donations ({stats.totalListings})
          </Link>

          <Link
            to="/requests/incoming"
            className="flex items-center gap-2.5 rounded-2xl border border-border-subtle bg-surface-subtle px-4 py-3 text-left text-xs font-bold text-brand-navy transition-colors hover:bg-brand-blue-soft/60"
          >
            <ClipboardList className="h-4 w-4 text-brand-blue" />
            Review Requests ({stats.pendingRequests})
          </Link>

          <Link
            to="/collections"
            className="flex items-center gap-2.5 rounded-2xl border border-border-subtle bg-surface-subtle px-4 py-3 text-xs font-bold text-brand-navy transition-colors hover:bg-brand-mint-soft/60"
          >
            <PackageCheck className="h-4 w-4 text-brand-teal" />
            Collection History
          </Link>

          <Link
            to="/wallet"
            className="flex items-center gap-2.5 rounded-2xl border border-border-subtle bg-surface-subtle px-4 py-3 text-xs font-bold text-brand-navy transition-colors hover:bg-brand-blue-soft/60"
          >
            <Wallet className="h-4 w-4 text-brand-cerulean" />
            Sales Wallet &amp; Payouts
          </Link>

          <Link
            to="/charity"
            className="flex items-center gap-2.5 rounded-2xl border border-border-subtle bg-surface-subtle px-4 py-3 text-xs font-bold text-brand-navy transition-colors hover:bg-brand-mint-soft/60"
          >
            <HeartHandshake className="h-4 w-4 text-brand-teal" />
            Charity Contributions
          </Link>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-brand-teal" />
          <span>
            Create &amp; manage donations across all 9 categories with automatic 15 km verified
            organization notifications, incoming request acceptance, and one-time QR pickup passes.
          </span>
        </div>
      </Card>

      {/* Listings & Incoming Requests */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card padding="md" id="donor-listings-panel">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-brand-navy">Your Donation Listings</h2>
            <Badge variant="neutral">{stats.totalListings} Total</Badge>
          </div>

          {recentDonations.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-border-subtle bg-surface-subtle p-5 text-center">
              <p className="text-xs font-semibold text-brand-navy">No donation listings yet</p>
              <p className="mt-1 text-xs text-muted">
                Listings you save as drafts or publish will appear here with remaining quantity
                and expiry status.
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {recentDonations.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface-subtle p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-brand-navy">{item.title}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-muted">
                      <span>{CATEGORY_LABELS[item.category]}</span>
                      <span>·</span>
                      <span>
                        {item.quantity_remaining}/{item.quantity_total} {item.quantity_unit}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-0.5">
                        <MapPin className="h-3 w-3" />
                        {item.pickup_city}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge
                      variant={
                        item.status === 'active'
                          ? 'mint'
                          : item.status === 'completed'
                            ? 'blue'
                            : 'neutral'
                      }
                    >
                      {item.status}
                    </Badge>
                    <span className="text-[11px] font-semibold text-muted">
                      {item.pricing_type === 'free'
                        ? 'Free'
                        : formatINR(Number(item.price_amount))}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card padding="md" id="donor-requests-panel">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-brand-navy">
              Incoming Receiver Requests
            </h2>
            <Badge variant={stats.pendingRequests > 0 ? 'amber' : 'neutral'}>
              {stats.pendingRequests} Pending
            </Badge>
          </div>

          {incomingRequests.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-border-subtle bg-surface-subtle p-5 text-center">
              <p className="text-xs font-semibold text-brand-navy">No incoming requests yet</p>
              <p className="mt-1 text-xs text-muted">
                Verified organizations within 15 km can request quantities once your donations are
                published.
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {incomingRequests.map((req) => (
                <li
                  key={req.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface-subtle p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-brand-navy">{req.donationTitle}</p>
                    <p className="mt-0.5 text-muted">
                      Qty: {req.requested_quantity} {req.quantityUnit} · Pickup:{' '}
                      {req.preferred_pickup_time}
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
      </div>

      {/* Notifications & Activity */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <NotificationsPanel
          notifications={notifications}
          unreadCount={unreadNotifications}
          emptyText="No notifications yet. Requests and QR collection updates appear here."
        />
        <ActivityTimelinePanel activities={activities} />
      </div>
    </div>
  );
};

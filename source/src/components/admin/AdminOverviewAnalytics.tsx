import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Building2,
  ClipboardCheck,
  Flag,
  HandHeart,
  Loader2,
  MapPin,
  Users,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { fetchAdminDashboardOverview } from '@/lib/adminService';
import { CATEGORY_LABELS, formatINR } from '@/lib/dashboardService';
import type { AdminDashboardOverview } from '@/types/database';

const WINDOW_OPTIONS = [
  { days: 7, label: 'Last 7 Days' },
  { days: 30, label: 'Last 30 Days' },
  { days: 90, label: 'Last 90 Days' },
  { days: 365, label: 'Last 365 Days' },
];

export const AdminOverviewAnalytics: React.FC = () => {
  const [days, setDays] = useState(30);
  const [overview, setOverview] = useState<AdminDashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async (selectedDays: number) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminDashboardOverview(selectedDays);
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview(days);
  }, [days, loadOverview]);

  if (loading) {
    return (
      <Card padding="lg">
        <div className="flex items-center gap-2 text-xs text-muted">
          <Loader2 className="h-4 w-4 animate-spin text-brand-blue" />
          Computing real database metrics &amp; analytics...
        </div>
      </Card>
    );
  }

  if (error || !overview) {
    return (
      <Card padding="lg" className="border-red-200">
        <div className="flex items-start gap-2 text-xs text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error ?? 'Analytics unavailable.'}</span>
        </div>
      </Card>
    );
  }

  const { metrics, activity_series, category_breakdown, geo_activity } = overview;
  const maxSeriesVal = Math.max(
    1,
    ...activity_series.map((s) => Math.max(s.donations_created, s.collections_verified)),
  );
  const maxCategoryCount = Math.max(
    1,
    ...category_breakdown.map((c) => c.count),
  );
  const totalFoodVsNonFood =
    metrics.food_donations_count + metrics.non_food_donations_count;
  const foodPct =
    totalFoodVsNonFood > 0
      ? Math.round((metrics.food_donations_count / totalFoodVsNonFood) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Date Filter Bar */}
      <Card padding="md">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-brand-blue" />
            <div>
              <h2 className="text-base font-extrabold text-brand-navy">
                Platform Metrics &amp; Analytics
              </h2>
              <p className="text-xs text-muted">
                Aggregated strictly from persisted PostgreSQL records ({overview.window_days}-day window)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Analytics date filter">
            {WINDOW_OPTIONS.map((opt) => (
              <button
                key={opt.days}
                type="button"
                onClick={() => setDays(opt.days)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  days === opt.days
                    ? 'bg-brand-cerulean text-white'
                    : 'border border-border-subtle bg-white text-brand-navy hover:bg-surface-canvas'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Card padding="md">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Total Users &amp; Roles</p>
              <p className="mt-1.5 text-2xl font-extrabold text-brand-navy">
                {metrics.total_users}
              </p>
              <p className="mt-1 text-xs text-muted">
                {metrics.donor_count} Donors · {metrics.receiver_count} Receivers · {metrics.admin_count} Admins
                {metrics.suspended_users > 0 ? ` · ${metrics.suspended_users} Suspended` : ''}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-blue-soft text-brand-blue">
              <Users className="h-5 w-5" />
            </span>
          </div>
        </Card>

        <Card padding="md">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Organization Verifications</p>
              <p className="mt-1.5 text-2xl font-extrabold text-brand-navy">
                {metrics.pending_org_verifications} Pending
              </p>
              <p className="mt-1 text-xs text-muted">
                {metrics.approved_orgs} Verified Organizations Active
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
              <Building2 className="h-5 w-5" />
            </span>
          </div>
        </Card>

        <Card padding="md">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Donation Listings</p>
              <p className="mt-1.5 text-2xl font-extrabold text-brand-navy">
                {metrics.active_donations} Active
              </p>
              <p className="mt-1 text-xs text-muted">
                {metrics.completed_donations} Completed · {metrics.expired_donations} Expired · {metrics.cancelled_donations} Cancelled
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-mint-soft text-brand-teal">
              <HandHeart className="h-5 w-5" />
            </span>
          </div>
        </Card>

        <Card padding="md">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Requests &amp; QR Collections</p>
              <p className="mt-1.5 text-2xl font-extrabold text-brand-navy">
                {metrics.successful_collections} Verified
              </p>
              <p className="mt-1 text-xs text-muted">
                {metrics.total_requests} Total Requests ({days}d window)
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-mint-soft text-brand-teal">
              <ClipboardCheck className="h-5 w-5" />
            </span>
          </div>
        </Card>

        <Card padding="md">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Non-Food Wallet &amp; Payouts</p>
              <p className="mt-1.5 text-2xl font-extrabold text-brand-navy">
                {formatINR(metrics.non_food_paid_total)}
              </p>
              <p className="mt-1 text-xs text-muted">
                {formatINR(metrics.pending_escrow_total)} Escrow · {metrics.pending_withdrawals_count} Pending Withdrawals ({formatINR(metrics.pending_withdrawals_amount)})
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-blue-soft text-brand-cerulean">
              <Wallet className="h-5 w-5" />
            </span>
          </div>
        </Card>

        <Card padding="md">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Safety Reports Attention</p>
              <p className="mt-1.5 text-2xl font-extrabold text-brand-navy">
                {metrics.open_reports_count} Open
              </p>
              <p className="mt-1 text-xs text-muted">
                Open &amp; Investigating Trust Reports
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <Flag className="h-5 w-5" />
            </span>
          </div>
        </Card>
      </div>

      {/* Activity Time Series & Food vs Non-Food */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card padding="lg" className="lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-brand-navy">
                Donations &amp; Collections Over Time
              </h3>
              <p className="text-xs text-muted">
                Daily counts across recent days in selected filter
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1 text-brand-blue">
                <span className="h-2.5 w-2.5 rounded-sm bg-brand-cerulean" /> Donations
              </span>
              <span className="inline-flex items-center gap-1 text-brand-teal">
                <span className="h-2.5 w-2.5 rounded-sm bg-brand-teal" /> Collections
              </span>
            </div>
          </div>

          {activity_series.length === 0 ? (
            <p className="mt-6 text-center text-xs text-muted">
              No daily activity rows in this period.
            </p>
          ) : (
            <div className="mt-5 flex h-44 items-end gap-1.5 overflow-x-auto pb-2">
              {activity_series.slice(-14).map((pt) => {
                const donH = Math.round((pt.donations_created / maxSeriesVal) * 100);
                const colH = Math.round((pt.collections_verified / maxSeriesVal) * 100);
                return (
                  <div
                    key={pt.day}
                    className="flex min-w-[28px] flex-1 flex-col items-center gap-1"
                    title={`${pt.day}: ${pt.donations_created} donations, ${pt.collections_verified} collections`}
                  >
                    <div className="flex h-32 w-full items-end justify-center gap-0.5">
                      <div
                        style={{ height: `${Math.max(pt.donations_created > 0 ? 10 : 2, donH)}%` }}
                        className="w-2.5 rounded-t bg-brand-cerulean transition-all"
                      />
                      <div
                        style={{ height: `${Math.max(pt.collections_verified > 0 ? 10 : 2, colH)}%` }}
                        className="w-2.5 rounded-t bg-brand-teal transition-all"
                      />
                    </div>
                    <span className="text-[10px] text-muted">{pt.day.slice(5)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card padding="lg" className="space-y-5 lg:col-span-5">
          <div>
            <h3 className="text-sm font-extrabold text-brand-navy">
              Food (Always Free) vs Non-Food Distribution
            </h3>
            <p className="text-xs text-muted">
              Food, Bakery &amp; Packaged Food remain strictly ₹0 across platform activity
            </p>

            <div className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between font-bold text-brand-navy">
                <span>Food / Bakery / Packaged ({metrics.food_donations_count})</span>
                <span>{foodPct}%</span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-surface-subtle">
                <div
                  style={{ width: `${foodPct}%` }}
                  className="h-full rounded-full bg-brand-teal"
                />
              </div>
              <div className="flex justify-between text-muted">
                <span>Non-Food Categories ({metrics.non_food_donations_count})</span>
                <span>{totalFoodVsNonFood > 0 ? 100 - foodPct : 0}%</span>
              </div>
            </div>
          </div>

          <div className="border-t border-border-subtle pt-4">
            <h4 className="text-xs font-extrabold text-brand-navy">
              Donor &amp; Receiver Activity Summary
            </h4>
            <div className="mt-2 grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-border-subtle bg-surface-subtle p-3">
                <p className="text-muted">Registered Donors</p>
                <p className="mt-1 text-base font-extrabold text-brand-navy">
                  {metrics.donor_count}
                </p>
              </div>
              <div className="rounded-xl border border-border-subtle bg-surface-subtle p-3">
                <p className="text-muted">Verified Orgs</p>
                <p className="mt-1 text-base font-extrabold text-brand-navy">
                  {metrics.approved_orgs}
                </p>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Category Breakdown & Privacy-Safe Geo Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card padding="lg" className="lg:col-span-6">
          <h3 className="text-sm font-extrabold text-brand-navy">
            Donations by Category ({days}d)
          </h3>
          {category_breakdown.length === 0 ? (
            <p className="mt-4 text-xs text-muted">No donations created in this date range.</p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {category_breakdown.map((row) => (
                <div key={row.category} className="space-y-1 text-xs">
                  <div className="flex justify-between font-semibold text-brand-navy">
                    <span>{CATEGORY_LABELS[row.category] ?? row.category}</span>
                    <span>{row.count}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                    <div
                      style={{
                        width: `${Math.round((row.count / maxCategoryCount) * 100)}%`,
                      }}
                      className="h-full rounded-full bg-brand-cerulean"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card padding="lg" className="lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-brand-teal" />
              <h3 className="text-sm font-extrabold text-brand-navy">
                City Activity Summary (Privacy-Safe Aggregate)
              </h3>
            </div>
            <Badge variant="mint">Zero PII</Badge>
          </div>
          {geo_activity.length === 0 ? (
            <p className="mt-4 text-xs text-muted">No city-level activity recorded in this window.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border-subtle text-muted">
                    <th className="pb-2 font-semibold">City</th>
                    <th className="pb-2 font-semibold">Donations</th>
                    <th className="pb-2 font-semibold">Verified Collections</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {geo_activity.map((g) => (
                    <tr key={g.city}>
                      <td className="py-2 font-bold text-brand-navy">{g.city}</td>
                      <td className="py-2 text-muted">{g.donations_count}</td>
                      <td className="py-2 font-semibold text-brand-teal">
                        {g.collections_count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};

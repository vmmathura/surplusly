import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Edit3,
  Loader2,
  MapPin,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/contexts/AuthContext';
import { formatDateShort, formatINR } from '@/lib/dashboardService';
import {
  cancelDonationListing,
  deleteDonationDraft,
  fetchDonorDonationsWithDetails,
  getDonationMediaUrl,
  toggleDonationAvailability,
  type DonationWithDetails,
} from '@/lib/donationService';
import {
  ALL_DONATION_CATEGORIES,
  CATEGORY_META,
  deriveDonorDisplayStatus,
  isFoodCategory,
  type DonorDisplayStatus,
} from '@/lib/validation/donationSchemas';

const ALL_STATUSES: readonly DonorDisplayStatus[] = [
  'Draft',
  'Published',
  'Requested',
  'Accepted',
  'Ready for Pickup',
  'Collected',
  'Cancelled',
  'Expired',
] as const;

function statusBadgeVariant(status: DonorDisplayStatus) {
  switch (status) {
    case 'Published':
    case 'Collected':
      return 'mint';
    case 'Accepted':
    case 'Ready for Pickup':
      return 'blue';
    case 'Requested':
      return 'amber';
    case 'Cancelled':
    case 'Expired':
      return 'red';
    default:
      return 'neutral';
  }
}

export const MyDonationsPage: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const publishedTitle = (location.state as { publishedTitle?: string } | null)?.publishedTitle;

  const [items, setItems] = useState<DonationWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    publishedTitle
      ? {
          type: 'success',
          text: `"${publishedTitle}" published. Verified organizations within 15 km have been notified.`,
        }
      : null
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadDonations = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const list = await fetchDonorDonationsWithDetails(user.id);
      setItems(list);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load your donations.',
      });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadDonations();
  }, [loadDonations]);

  const enriched = useMemo(
    () =>
      items.map((item) => ({
        ...item,
        displayStatus: deriveDonorDisplayStatus(item.donation, item.requests),
      })),
    [items]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((entry) => {
      const matchesCat =
        categoryFilter === 'all' || entry.donation.category === categoryFilter;
      const matchesStatus =
        statusFilter === 'all' || entry.displayStatus === statusFilter;
      const matchesQuery =
        q.length === 0 ||
        entry.donation.title.toLowerCase().includes(q) ||
        entry.donation.description.toLowerCase().includes(q) ||
        entry.donation.pickup_city.toLowerCase().includes(q);
      return matchesCat && matchesStatus && matchesQuery;
    });
  }, [categoryFilter, enriched, search, statusFilter]);

  const handleAction = async (
    action: 'publish' | 'pause' | 'cancel' | 'delete',
    entry: DonationWithDetails & { displayStatus: DonorDisplayStatus }
  ) => {
    if (!user) return;
    setBanner(null);
    setBusyId(entry.donation.id);
    try {
      if (action === 'publish') {
        await toggleDonationAvailability(entry.donation.id, user.id, 'active');
        setBanner({ type: 'success', text: `"${entry.donation.title}" is now Published.` });
      } else if (action === 'pause') {
        await toggleDonationAvailability(entry.donation.id, user.id, 'draft');
        setBanner({ type: 'success', text: `"${entry.donation.title}" moved to Draft.` });
      } else if (action === 'cancel') {
        await cancelDonationListing(entry.donation.id, user.id);
        setBanner({ type: 'success', text: `"${entry.donation.title}" cancelled.` });
      } else {
        await deleteDonationDraft(entry.donation.id, user.id);
        setBanner({ type: 'success', text: `Draft "${entry.donation.title}" deleted.` });
      }
      await loadDonations();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Action failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card variant="mint" padding="lg">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-extrabold text-brand-navy">My Donations</h1>
            <p className="mt-1 text-sm text-muted">
              Manage drafts, published listings, incoming pickup states, and availability.
            </p>
          </div>
          <Link
            to="/donate/new"
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-brand-cerulean px-5 text-xs font-semibold text-white shadow-cta hover:bg-brand-blue"
          >
            <PlusCircle className="h-4 w-4" />
            Create Donation
          </Link>
        </div>
      </Card>

      {banner && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border p-4 text-xs font-medium ${
            banner.type === 'success'
              ? 'border-[#cdece5] bg-brand-mint-soft text-[#007B68]'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Search & Filters */}
      <Card padding="md" className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-7">
            <Input
              aria-label="Search my donations"
              placeholder="Search by item name, description, or city..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <div className="sm:col-span-5">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-11 w-full rounded-xl border border-border-subtle bg-white px-3 text-sm text-brand-navy focus:border-brand-blue focus:outline-none"
            >
              <option value="all">All 9 Categories</option>
              {ALL_DONATION_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_META[cat].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              statusFilter === 'all'
                ? 'bg-brand-cerulean text-white'
                : 'border border-border-subtle bg-white text-brand-navy hover:bg-surface-canvas'
            }`}
          >
            All ({enriched.length})
          </button>
          {ALL_STATUSES.map((st) => {
            const count = enriched.filter((e) => e.displayStatus === st).length;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === st
                    ? 'bg-brand-cerulean text-white'
                    : 'border border-border-subtle bg-white text-brand-navy hover:bg-surface-canvas'
                }`}
              >
                {st} ({count})
              </button>
            );
          })}
        </div>
      </Card>

      {loading ? (
        <Card padding="lg">
          <div className="flex items-center gap-3 text-sm font-semibold text-brand-navy">
            <Loader2 className="h-5 w-5 animate-spin text-brand-blue" />
            Loading your donations from Supabase...
          </div>
        </Card>
      ) : filtered.length === 0 ? (
        <Card padding="lg" className="text-center">
          <p className="text-sm font-bold text-brand-navy">
            {items.length === 0 ? 'No donations created yet' : 'No donations match your filters'}
          </p>
          <p className="mt-1 text-xs text-muted">
            {items.length === 0
              ? 'Start by creating a free surplus food or item listing.'
              : 'Try clearing your search or selecting another status tab.'}
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((entry) => {
            const { donation, media, requests, displayStatus } = entry;
            const cover = media.find((m) => m.media_type === 'image');
            const isFood = isFoodCategory(donation.category);
            const canEdit = ['Draft', 'Published', 'Requested'].includes(displayStatus);
            const canPause = displayStatus === 'Published' && requests.length === 0;
            const canPublish =
              displayStatus === 'Draft' && new Date(donation.expires_at).getTime() > Date.now();
            const canCancel = ['Draft', 'Published', 'Requested'].includes(displayStatus);
            const canDelete = displayStatus === 'Draft';
            const isBusy = busyId === donation.id;

            return (
              <Card key={donation.id} padding="md">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex gap-4">
                    {cover ? (
                      <img
                        src={getDonationMediaUrl(cover.storage_path)}
                        alt={donation.title}
                        className="h-20 w-24 shrink-0 rounded-2xl border border-border-subtle object-cover"
                      />
                    ) : (
                      <div className="flex h-20 w-24 shrink-0 items-center justify-center rounded-2xl border border-border-subtle bg-surface-canvas text-xs font-semibold text-muted">
                        {CATEGORY_META[donation.category].label}
                      </div>
                    )}

                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-extrabold text-brand-navy">
                          {donation.title}
                        </h2>
                        <Badge variant={statusBadgeVariant(displayStatus)}>{displayStatus}</Badge>
                        <Badge variant={isFood || donation.pricing_type === 'free' ? 'mint' : 'blue'}>
                          {isFood || donation.pricing_type === 'free'
                            ? 'Free'
                            : formatINR(Number(donation.price_amount))}
                        </Badge>
                      </div>

                      <p className="line-clamp-2 text-xs text-muted">{donation.description}</p>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                        <span>
                          Qty:{' '}
                          <strong className="text-brand-navy">
                            {donation.quantity_remaining}/{donation.quantity_total}{' '}
                            {donation.quantity_unit}
                          </strong>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-brand-teal" />
                          {donation.pickup_city}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-brand-blue" />
                          Deadline: {formatDateShort(donation.expires_at)}
                        </span>
                        <span>Requests: {requests.length}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {canEdit && (
                      <Link
                        to={`/donate/${donation.id}/edit`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border-subtle bg-white px-3.5 text-xs font-semibold text-brand-navy hover:bg-surface-canvas"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </Link>
                    )}

                    {canPublish && (
                      <Button
                        variant="teal"
                        size="sm"
                        disabled={isBusy}
                        leftIcon={<PlayCircle className="h-3.5 w-3.5" />}
                        onClick={() => void handleAction('publish', entry)}
                      >
                        Publish
                      </Button>
                    )}

                    {canPause && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        leftIcon={<PauseCircle className="h-3.5 w-3.5" />}
                        onClick={() => void handleAction('pause', entry)}
                      >
                        Pause
                      </Button>
                    )}

                    {canCancel && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        leftIcon={<XCircle className="h-3.5 w-3.5 text-red-600" />}
                        onClick={() => void handleAction('cancel', entry)}
                      >
                        Cancel
                      </Button>
                    )}

                    {canDelete && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isBusy}
                        leftIcon={<Trash2 className="h-3.5 w-3.5 text-red-600" />}
                        onClick={() => void handleAction('delete', entry)}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Clock, Loader2, Lock, MapPin, Search, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { VerificationGateNotice } from '@/components/organization/VerificationGateNotice';
import { useAuth } from '@/contexts/AuthContext';
import { formatDateShort, formatINR } from '@/lib/dashboardService';
import {
  fetchAvailableDonationsNearby,
  getDonationMediaUrl,
} from '@/lib/donationService';
import {
  canAccessReceiverActions,
  isOrganizationReceiver,
} from '@/lib/roleUtils';
import {
  ALL_DONATION_CATEGORIES,
  CATEGORY_META,
  isFoodCategory,
} from '@/lib/validation/donationSchemas';
import type { NearbyDonationItem } from '@/types/database';

export const NearbyDonationsPage: React.FC = () => {
  const { profile, organization } = useAuth();
  const [items, setItems] = useState<NearbyDonationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<string>('');
  const [search, setSearch] = useState('');

  const orgGateBlocked =
    isOrganizationReceiver(profile, organization) &&
    !canAccessReceiverActions(profile, organization);

  const loadNearby = useCallback(async () => {
    if (orgGateBlocked) {
      setItems([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const results = await fetchAvailableDonationsNearby({
        radiusKm: 15,
        category: category || null,
        search: search || null,
      });
      setItems(results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load nearby donations.');
    } finally {
      setLoading(false);
    }
  }, [category, orgGateBlocked, search]);

  useEffect(() => {
    void loadNearby();
  }, [loadNearby]);

  return (
    <div className="space-y-6">
      <Card variant="mint" padding="lg">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <Badge variant="mint" icon={<MapPin className="h-3 w-3" />}>
                15 km Verified Match Feed
              </Badge>
              <Badge variant="neutral" icon={<Lock className="h-3 w-3" />}>
                Address Protected
              </Badge>
            </div>
            <h1 className="mt-3 text-2xl font-extrabold text-brand-navy">
              Nearby Available Donations
            </h1>
            <p className="mt-1 text-sm text-muted">
              Only active, non-expired listings within 15 km are shown. Exact pickup address and
              phone unlock only after request acceptance.
            </p>
          </div>
        </div>
      </Card>

      {orgGateBlocked ? (
        <VerificationGateNotice organization={organization} />
      ) : (
        <>
          <Card padding="md">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <Input
                  aria-label="Search nearby donations"
                  placeholder="Search available items or city..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  leftIcon={<Search className="h-4 w-4" />}
                />
              </div>
              <div className="sm:col-span-5">
                <select
                  aria-label="Filter nearby category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-11 w-full rounded-xl border border-border-subtle bg-white px-3 text-sm text-brand-navy focus:border-brand-blue focus:outline-none"
                >
                  <option value="">All Categories</option>
                  {ALL_DONATION_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_META[cat].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </Card>

          {loading ? (
            <Card padding="lg">
              <div className="flex items-center gap-3 text-sm font-semibold text-brand-navy">
                <Loader2 className="h-5 w-5 animate-spin text-brand-blue" />
                Searching verified 15 km matches in Supabase...
              </div>
            </Card>
          ) : error ? (
            <Card padding="lg" className="border-red-200">
              <div className="flex items-start gap-2 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            </Card>
          ) : items.length === 0 ? (
            <Card padding="lg" className="text-center">
              <ShieldCheck className="mx-auto h-8 w-8 text-brand-teal" />
              <p className="mt-2 text-sm font-bold text-brand-navy">
                No active donations within 15 km right now
              </p>
              <p className="mt-1 text-xs text-muted">
                Verified organizations are notified automatically when nearby donors publish
                surplus items.
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {items.map((item) => {
                const food = isFoodCategory(item.category);
                return (
                  <Card key={item.id} hoverable padding="md" className="flex flex-col justify-between">
                    <div>
                      {item.cover_image_path && (
                        <img
                          src={getDonationMediaUrl(item.cover_image_path)}
                          alt={item.title}
                          className="mb-3 h-40 w-full rounded-2xl object-cover"
                        />
                      )}
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-base font-extrabold text-brand-navy">{item.title}</h2>
                        <Badge variant={food || item.pricing_type === 'free' ? 'mint' : 'blue'}>
                          {food || item.pricing_type === 'free'
                            ? 'Free'
                            : formatINR(Number(item.price_amount))}
                        </Badge>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-4 space-y-1.5 border-t border-border-subtle pt-3 text-xs text-muted">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-brand-navy">
                          {item.quantity_remaining} {item.quantity_unit} available
                        </span>
                        <Badge variant="neutral">{CATEGORY_META[item.category].label}</Badge>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-brand-teal" />
                          {item.pickup_city}
                          {item.distance_km != null ? ` · ${item.distance_km} km` : ''}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-brand-blue" />
                          Until {formatDateShort(item.expires_at)}
                        </span>
                      </div>
                      <div className="pt-2">
                        <Link
                          to={`/discover/${item.id}`}
                          className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-brand-cerulean px-4 text-xs font-semibold text-white shadow-cta hover:bg-brand-blue"
                        >
                          View Details &amp; Request
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};

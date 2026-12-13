import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  History,
  Loader2,
  MapPin,
  Search,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { fetchCollectionHistory } from '@/lib/collectionService';
import { formatDateShort } from '@/lib/dashboardService';
import {
  ALL_DONATION_CATEGORIES,
  CATEGORY_META,
} from '@/lib/validation/donationSchemas';
import type { CollectionHistoryItem } from '@/types/database';

export const CollectionHistoryPage: React.FC = () => {
  const [records, setRecords] = useState<CollectionHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchCollectionHistory();
      setRecords(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load collection history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((item) => {
      const matchesCat =
        categoryFilter === 'all' || item.donation_category === categoryFilter;
      const matchesSearch =
        q.length === 0 ||
        item.donation_title.toLowerCase().includes(q) ||
        item.organization_name.toLowerCase().includes(q) ||
        item.donor_name.toLowerCase().includes(q) ||
        item.pickup_city.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [categoryFilter, records, search]);

  return (
    <div className="space-y-6">
      <Card variant="mint" padding="lg">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-brand-teal" />
              <Badge variant="mint">QR-Verified Handovers</Badge>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-brand-navy">
              Collection History
            </h1>
            <p className="mt-1 text-sm text-muted">
              Verified handovers for donations you shared and surplus items you collected.
            </p>
          </div>
          <Badge variant="navy">{records.length} Verified</Badge>
        </div>
      </Card>

      <Card padding="md">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-7">
            <Input
              aria-label="Search collection history"
              placeholder="Search by donation, organization, donor, or city..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <div className="sm:col-span-5">
            <select
              aria-label="Filter collection category"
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
      </Card>

      {loading ? (
        <Card padding="lg">
          <div className="flex items-center gap-3 text-sm font-semibold text-brand-navy">
            <Loader2 className="h-5 w-5 animate-spin text-brand-blue" />
            Loading verified collections...
          </div>
        </Card>
      ) : error ? (
        <Card padding="lg" className="border-red-200">
          <div className="flex items-start gap-2 text-xs text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        </Card>
      ) : filtered.length === 0 ? (
        <Card padding="lg" className="text-center">
          <p className="text-sm font-bold text-brand-navy">
            {records.length === 0
              ? 'No verified collections recorded yet'
              : 'No collection records match your filters'}
          </p>
          <p className="mt-1 text-xs text-muted">
            Completed pickups verified via single-use QR tokens appear here with exact timestamps.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <Card key={item.id} padding="md">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-extrabold text-brand-navy">
                      {item.donation_title}
                    </h2>
                    <Badge variant="neutral">
                      {CATEGORY_META[item.donation_category].label}
                    </Badge>
                    <Badge variant="mint" icon={<CheckCircle2 className="h-3 w-3" />}>
                      Verified Collection
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                    <span className="inline-flex items-center gap-1 font-semibold text-brand-navy">
                      <Building2 className="h-3.5 w-3.5 text-brand-blue" />
                      {item.organization_name}
                    </span>
                    <span>
                      Qty:{' '}
                      <strong className="text-brand-navy">
                        {item.collected_quantity} {item.quantity_unit}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-brand-teal" />
                      {item.pickup_city}
                    </span>
                  </div>
                </div>

                <div className="shrink-0 text-left text-xs text-muted sm:text-right">
                  <p className="inline-flex items-center gap-1 font-semibold text-brand-navy">
                    <Clock className="h-3.5 w-3.5 text-brand-blue" />
                    {formatDateShort(item.verified_at)}
                  </p>
                  <p className="mt-0.5 text-[11px]">
                    Donor: {item.donor_name || 'Verified Donor'}
                  </p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
